begin;

-- A competition's released model configuration is immutable under the
-- existing model-config trigger; a provider is part of that configuration.
alter table public.model_configs add column provider text not null default 'huggingface'
  check (provider in ('huggingface','groq'));
alter table public.model_configs add constraint groq_model_config_allowed
  check (provider<>'groq' or (
    model_name in ('openai/gpt-oss-20b','openai/gpt-oss-120b')
    and model_revision='provider-managed' and system_prompt_version='html-v1'
    and max_output_tokens between 1 and 4000
    and max_html_bytes between 1 and 32768
    and max_generation_seconds between 1 and 60
  ));

-- Account-wide reservations across ALL Groq models, including failures and
-- ambiguous responses. No FK or user identity: deleting an account must not
-- delete the budget ledger and reopen capacity. No prompts or credentials.
create table public.groq_inference_reservations (
  attempt_id uuid primary key,
  model_name text not null check(model_name in ('openai/gpt-oss-20b','openai/gpt-oss-120b')),
  reserved_at timestamptz not null default clock_timestamp(),
  prompt_bound integer not null check(prompt_bound between 1024 and 7000),
  completion_bound integer not null check(completion_bound between 1 and 4000),
  reserved_tokens integer generated always as (prompt_bound+completion_bound) stored,
  state text not null default 'pending' check(state in ('pending','success','failed','anomaly')),
  settled_at timestamptz,
  actual_prompt_tokens integer check(actual_prompt_tokens>=0),
  actual_completion_tokens integer check(actual_completion_tokens>=0),
  actual_total_tokens integer check(actual_total_tokens>=0)
);
create index groq_reservations_time_idx on public.groq_inference_reservations(reserved_at desc);
alter table public.groq_inference_reservations enable row level security;
revoke all on table public.groq_inference_reservations from public,anon,authenticated;
grant all on table public.groq_inference_reservations to service_role;

create function public.reserve_groq_attempt(
  p_user uuid,p_guest uuid,p_challenge uuid,p_prompt_hash text,p_prompt_length integer,p_daily_cap integer,
  p_prompt_bound integer,p_request_limit integer,p_daily_token_limit integer,p_window_request_limit integer,p_window_token_limit integer
) returns jsonb language plpgsql set search_path='' as $$
declare m public.model_configs; a public.attempts; stamp timestamptz; tokens integer; n bigint; t bigint;
begin
  if p_daily_cap is null or p_daily_cap not between 1 and 40 or
     p_request_limit is null or p_request_limit not between 1 and 40 or
     p_daily_token_limit is null or p_daily_token_limit not between 1 and 160000 or
     p_window_request_limit is null or p_window_request_limit not between 1 and 6 or
     p_window_token_limit is null or p_window_token_limit not between 1 and 7000 or
     p_prompt_bound is null or p_prompt_bound not between 1024 and 7000 then
    raise exception 'invalid Groq rate limits' using errcode='22023';
  end if;
  -- A single application-scoped lock across every Groq model/session and
  -- Worker instance. Reserve before dispatch, never refund after errors.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('one-shot-groq-account')::bigint);
  stamp:=clock_timestamp();
  select mc.* into m from public.challenges c join public.model_configs mc on mc.id=c.model_config_id
    where c.id=p_challenge and c.status='scheduled' and c.starts_at<=now() and c.ends_at>now() and mc.provider='groq';
  if not found then raise exception 'pinned Groq challenge unavailable' using errcode='PT503';end if;
  if exists(select 1 from public.groq_inference_reservations where state='anomaly'
     or (state='pending' and reserved_at<stamp-interval '2 minutes')) then
    raise exception 'Groq usage requires operator review' using errcode='PT503';
  end if;
  tokens:=p_prompt_bound+m.max_output_tokens;
  -- Two-minute rolling window covers limited dispatch latency and provider
  -- request arrival uncertainty; 24 hours + 2 minutes remains conservative
  -- across resets and midnight. Count full reserved tokens, not actual usage.
  select count(*),coalesce(sum(reserved_tokens),0) into n,t from public.groq_inference_reservations
    where reserved_at>stamp-interval '2 minutes';
  if n>=p_window_request_limit or t+tokens>p_window_token_limit then
    raise exception 'temporary generation capacity reached' using errcode='PT429';end if;
  select count(*),coalesce(sum(reserved_tokens),0) into n,t from public.groq_inference_reservations
    where reserved_at>stamp-interval '24 hours 2 minutes';
  if n>=p_request_limit or t+tokens>p_daily_token_limit then
    raise exception 'daily Groq capacity reached' using errcode='PT429';end if;
  a:=public.reserve_attempt_with_quota(p_user,p_guest,p_challenge,p_prompt_hash,p_prompt_length,p_daily_cap);
  a:=public.start_generation(a.id);
  insert into public.groq_inference_reservations(attempt_id,model_name,prompt_bound,completion_bound)
    values(a.id,m.model_name,p_prompt_bound,m.max_output_tokens) returning reserved_at into stamp;
  return jsonb_build_object('attempt',to_jsonb(a),'dispatch_before',stamp+interval '15 seconds');
end $$;

create function public.finish_groq_usage(p_attempt uuid,p_outcome text,p_prompt_tokens integer default null,p_completion_tokens integer default null,p_total_tokens integer default null)
returns jsonb language plpgsql set search_path='' as $$
declare r public.groq_inference_reservations; result text;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('one-shot-groq-account')::bigint);
  select * into r from public.groq_inference_reservations where attempt_id=p_attempt for update;
  if not found then raise exception 'unknown Groq reservation' using errcode='22023';end if;
  if p_outcome not in ('success','failed','anomaly') then raise exception 'invalid outcome' using errcode='22023';end if;
  if r.state<>'pending' then return jsonb_build_object('state',r.state);end if;
  result:=p_outcome;
  if p_outcome='success' or p_prompt_tokens is not null or p_completion_tokens is not null or p_total_tokens is not null then
    if p_prompt_tokens is null or p_completion_tokens is null or p_total_tokens is null
       or p_prompt_tokens<0 or p_completion_tokens<0 or p_total_tokens<0
       or p_total_tokens::bigint<>p_prompt_tokens::bigint+p_completion_tokens::bigint
       or p_prompt_tokens>r.prompt_bound or p_completion_tokens>r.completion_bound or p_total_tokens>r.reserved_tokens then result:='anomaly';end if;
  end if;
  update public.groq_inference_reservations set state=result,settled_at=clock_timestamp(),
    actual_prompt_tokens=case when p_prompt_tokens>=0 then p_prompt_tokens end,
    actual_completion_tokens=case when p_completion_tokens>=0 then p_completion_tokens end,
    actual_total_tokens=case when p_total_tokens>=0 then p_total_tokens end
    where attempt_id=p_attempt;
  return jsonb_build_object('state',result);
end $$;

revoke all on function public.reserve_groq_attempt(uuid,uuid,uuid,text,integer,integer,integer,integer,integer,integer,integer) from public,anon,authenticated;
grant execute on function public.reserve_groq_attempt(uuid,uuid,uuid,text,integer,integer,integer,integer,integer,integer,integer) to service_role;
revoke all on function public.finish_groq_usage(uuid,text,integer,integer,integer) from public,anon,authenticated;
grant execute on function public.finish_groq_usage(uuid,text,integer,integer,integer) to service_role;
commit;
