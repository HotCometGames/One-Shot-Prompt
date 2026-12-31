begin;
-- Historical failure reasons remain NULL and can never become retryable by inference.
alter table public.attempts add column failure_reason text check(failure_reason in ('provider_rate_limited','provider_ambiguous','provider_unavailable','invalid_provider_response','invalid_output','format_invalid','unsafe_output','storage_failure','generation_timeout','unknown'));
alter table public.attempts add column retry_ledger_id uuid unique;
alter table public.attempts add column retry_started_at timestamptz;
alter table public.attempts add column first_failure_reason text check(first_failure_reason in ('provider_rate_limited','format_invalid'));
-- Digest and its shot binding expire together. No permanent network identifier is added.
alter table public.release_network_attempts add column attempt_id uuid references public.attempts(id) on delete set null;
create or replace function public.reserve_release_groq_attempt(
 p_user uuid,p_guest uuid,p_challenge uuid,p_prompt_hash text,p_prompt_length integer,p_daily_cap integer,
 p_prompt_bound integer,p_request_limit integer,p_daily_token_limit integer,p_window_request_limit integer,p_window_token_limit integer,p_network_digest text
) returns jsonb language plpgsql set search_path='' as $$
declare c public.challenges; result jsonb;
begin
 if p_network_digest is null or p_network_digest !~ '^[a-f0-9]{64}$' or p_daily_cap not between 1 and 10 or p_request_limit not between 1 and 10 or p_daily_token_limit not between 1 and 40000 or p_window_request_limit not between 1 and 4 or p_window_token_limit not between 1 and 6500 then
   raise exception 'invalid release guard' using errcode='22023';
 end if;
 select ch.* into c from public.challenges ch join public.model_configs m on m.id=ch.model_config_id where ch.id=p_challenge and (ch.title='Public creative beta v1' or (ch.release_day is not null and m.provider='groq' and m.system_prompt_version='html-v2' and m.model_name='openai/gpt-oss-120b' and m.max_input_characters=600)) and ch.status='scheduled' and ch.starts_at<=now() and ch.ends_at>now();
 if not found then raise exception 'release challenge unavailable' using errcode='PT503'; end if;
 -- The insert and all quota/identity reservations commit atomically.
 insert into public.release_network_attempts(challenge_id,network_digest,expires_at) values(c.id,p_network_digest,c.ends_at+interval '24 hours');
 result:=public.reserve_groq_attempt(p_user,p_guest,p_challenge,p_prompt_hash,p_prompt_length,p_daily_cap,p_prompt_bound,p_request_limit,p_daily_token_limit,p_window_request_limit,p_window_token_limit);
 update public.release_network_attempts set attempt_id=(result->'attempt'->>'id')::uuid where challenge_id=c.id and network_digest=p_network_digest;
 return result;
end $$;

-- Reserve a second dispatch, never a second ranked shot. Only explicit HTTP 429 or screened pre-write format validation failure are
-- retryable classifications; initial ledger remains intact regardless of outcome.
create function public.reserve_release_groq_retry(
 p_user uuid,p_guest uuid,p_challenge uuid,p_prompt_hash text,p_prompt_length integer,p_daily_cap integer,
 p_prompt_bound integer,p_request_limit integer,p_daily_token_limit integer,p_window_request_limit integer,p_window_token_limit integer,p_network_digest text
) returns jsonb language plpgsql set search_path='' as $$
declare a public.attempts; g public.guest_sessions; m public.model_configs; stamp timestamptz; day date; n bigint; t bigint; tokens integer; dispatch_id uuid:=gen_random_uuid();
begin
 if (p_user is null)=(p_guest is null) or p_network_digest is null or p_network_digest !~ '^[a-f0-9]{64}$' or p_daily_cap is null or p_daily_cap not between 1 and 10 or p_request_limit is null or p_request_limit not between 1 and 10 or p_daily_token_limit is null or p_daily_token_limit not between 1 and 40000 or p_window_request_limit is null or p_window_request_limit not between 1 and 4 or p_window_token_limit is null or p_window_token_limit not between 1 and 6500 or p_prompt_bound is null or p_prompt_bound not between 1024 and 7000 then raise exception 'invalid retry guard' using errcode='22023';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('one-shot-groq-account')::bigint);
 stamp:=clock_timestamp(); day:=(stamp at time zone 'UTC')::date;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('one-shot-daily-quota'),pg_catalog.hashtext(day::text));
 select mc.* into m from public.challenges c join public.model_configs mc on mc.id=c.model_config_id where c.id=p_challenge and c.release_day is not null and c.status='scheduled' and c.starts_at<=now() and c.ends_at>now() and mc.provider='groq' and mc.model_name='openai/gpt-oss-120b' and mc.system_prompt_version='html-v2';
 if not found then raise exception 'retry unavailable' using errcode='PT503';end if;
 if p_prompt_length is null or p_prompt_length not between 1 and m.max_input_characters then raise exception 'invalid prompt length' using errcode='22023';end if;
 if p_user is not null then perform public.require_active(p_user);perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text||p_challenge::text,0));
 else select * into g from public.guest_sessions where id=p_guest for update;if not found or g.expires_at<=now() or g.claimed_by is not null then raise exception 'retry unavailable';end if;end if;
 select a0.* into a from public.attempts a0 join public.release_network_attempts n0 on n0.attempt_id=a0.id and n0.challenge_id=a0.challenge_id where a0.challenge_id=p_challenge and n0.network_digest=p_network_digest and n0.expires_at>now() and ((p_user is not null and a0.user_id=p_user) or (p_guest is not null and a0.guest_session_id=p_guest and a0.user_id is null)) for update of a0;
 if not found or a.status<>'failed' or (a.failure_reason is null or a.failure_reason not in ('provider_rate_limited','format_invalid')) or a.retry_ledger_id is not null or a.completed_at is null or a.completed_at<=now()-interval '10 minutes' or a.prompt_hash is distinct from p_prompt_hash or a.result_storage_key is not null or (a.expires_at is not null and a.expires_at<=now()) or not exists(select 1 from public.groq_inference_reservations r where r.attempt_id=a.id and ((a.failure_reason='provider_rate_limited' and r.state='failed' and r.actual_total_tokens is null) or (a.failure_reason='format_invalid' and r.state='success' and r.actual_total_tokens is not null))) then raise exception 'retry unavailable';end if;
 if exists(select 1 from public.groq_inference_reservations where state='anomaly' or (state='pending' and reserved_at<stamp-interval '2 minutes')) then raise exception 'Groq usage requires operator review' using errcode='PT503';end if;
 tokens:=p_prompt_bound+m.max_output_tokens;
 select count(*),coalesce(sum(reserved_tokens),0) into n,t from public.groq_inference_reservations where reserved_at>stamp-interval '2 minutes';if n>=p_window_request_limit or t+tokens>p_window_token_limit then raise exception 'temporary generation capacity reached' using errcode='PT429';end if;
 select count(*),coalesce(sum(reserved_tokens),0) into n,t from public.groq_inference_reservations where reserved_at>stamp-interval '24 hours 2 minutes';if n>=p_request_limit or t+tokens>p_daily_token_limit then raise exception 'daily Groq capacity reached' using errcode='PT429';end if;
 select coalesce(generation_attempts,0) into n from public.daily_usage where date=day;if coalesce(n,0)>=p_daily_cap then raise exception 'daily capacity reached' using errcode='PT429';end if;
 insert into public.groq_inference_reservations(attempt_id,model_name,prompt_bound,completion_bound) values(dispatch_id,m.model_name,p_prompt_bound,m.max_output_tokens) returning reserved_at into stamp;
 insert into public.daily_usage(date,generation_attempts) values(day,1) on conflict(date) do update set generation_attempts=public.daily_usage.generation_attempts+1;
 delete from public.storage_deletions where storage_key='attempts/'||a.id::text||'.html' and queued_at>now()-interval '10 minutes';
 update public.attempts set status='generating',retry_started_at=stamp,first_failure_reason=a.failure_reason,retry_ledger_id=dispatch_id,failure_reason=null,completed_at=null,generation_duration=null where id=a.id returning * into a;
 return jsonb_build_object('attempt',to_jsonb(a),'dispatch_id',dispatch_id,'dispatch_before',stamp+interval '15 seconds');
end $$;
create function public.finish_release_dispatch(p_attempt uuid,p_dispatch uuid,p_success boolean,p_duration integer,p_failure_reason text default null,p_hash text default null,p_key text default null,p_bytes integer default null) returns public.attempts language plpgsql set search_path='' as $$
declare a public.attempts; r public.groq_inference_reservations;
begin
 select * into a from public.attempts where id=p_attempt for update;
 if not found or coalesce(a.retry_ledger_id,a.id) is distinct from p_dispatch then raise exception 'dispatch unavailable';end if;
 if a.status in ('completed','failed') then return a;end if;
 select * into r from public.groq_inference_reservations where attempt_id=p_dispatch;
 if not found or r.state='pending' or (p_success and r.state<>'success') then raise exception 'dispatch unsettled';end if;
 if p_success then p_failure_reason:=null;
 elsif p_failure_reason='provider_rate_limited' and (r.state<>'failed' or r.actual_total_tokens is not null) then p_failure_reason:='unknown';
 elsif p_failure_reason='format_invalid' and (r.state<>'success' or r.actual_total_tokens is null) then p_failure_reason:='unknown';end if;
 a:=public.finish_generation(p_attempt,p_success,p_duration,p_hash,p_key,p_bytes);
 update public.attempts set failure_reason=case when p_success then null else coalesce(p_failure_reason,'unknown') end where id=a.id returning * into a;
 return a;
end $$;
create or replace function public.get_attempt(p_user uuid,p_guest uuid,p_challenge uuid) returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',a.id,'challenge_id',a.challenge_id,'status',a.status,'claimed',a.user_id is not null,
    'failure_reason',a.failure_reason,'retryable',coalesce(a.status='failed' and a.failure_reason in ('provider_rate_limited','format_invalid') and a.retry_ledger_id is null and a.completed_at>now()-interval '10 minutes' and exists(select 1 from public.challenges c where c.id=a.challenge_id and c.release_day is not null and c.status='scheduled' and c.starts_at<=now() and c.ends_at>now()),false),'title',a.draft_title,'description',a.draft_description,'tags',a.draft_tags,'created_at',a.created_at,
    'published_id',(select p.id from public.projects p where p.attempt_id=a.id and p.visibility='public' and p.moderation_status='approved'))
  from public.attempts a where a.challenge_id=p_challenge and (
    (p_user is not null and p_guest is null and a.user_id=p_user) or
    (p_user is null and p_guest is not null and a.guest_session_id=p_guest and a.user_id is null and a.expires_at>now()
      and exists(select 1 from public.guest_sessions g where g.id=p_guest and g.claimed_by is null and g.expires_at>now()))
  ) limit 1
$$;


create or replace function public.maintenance() returns void language plpgsql set search_path='' as $$
declare c uuid;
begin
  for c in select id from public.challenges where status='scheduled' and finalized_at is null and voting_ends_at<=now() order by id
  loop perform public.finalize_challenge(c); end loop;
  delete from public.attempts where user_id is null and expires_at<=now();
  delete from public.guest_sessions where expires_at<=now();
  delete from public.play_receipts where played_on < (now() at time zone 'UTC')::date-2;
  -- Cancel abandoned reservations or generation jobs; still consume the shot.
  update public.attempts a set status='failed',completed_at=now()
    from public.challenges c0 join public.model_configs m on m.id=c0.model_config_id
    where a.challenge_id=c0.id and a.status in ('reserved','generating')
      and coalesce(a.retry_started_at,a.created_at)+make_interval(secs=>m.max_generation_seconds+120)<now();
end $$;

revoke all on function public.reserve_release_groq_retry(uuid,uuid,uuid,text,integer,integer,integer,integer,integer,integer,integer,text) from public,anon,authenticated;
grant execute on function public.reserve_release_groq_retry(uuid,uuid,uuid,text,integer,integer,integer,integer,integer,integer,integer,text) to service_role;
revoke all on function public.finish_release_dispatch(uuid,uuid,boolean,integer,text,text,text,integer) from public,anon,authenticated;
grant execute on function public.finish_release_dispatch(uuid,uuid,boolean,integer,text,text,text,integer) to service_role;
commit;
