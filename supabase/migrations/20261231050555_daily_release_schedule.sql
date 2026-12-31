begin;
-- Null means historical/private challenge, not a public daily release.
alter table public.challenges add column release_day integer unique check (release_day between 1 and 1000000);
-- The newer prompt contract is pinned independently; no existing config is changed.
alter table public.model_configs drop constraint groq_model_config_allowed;
alter table public.model_configs add constraint groq_model_config_allowed check (provider<>'groq' or (model_name in ('openai/gpt-oss-20b','openai/gpt-oss-120b') and model_revision='provider-managed' and system_prompt_version in ('html-v1','html-v2') and max_output_tokens between 1 and 4000 and max_html_bytes between 1 and 32768 and max_generation_seconds between 1 and 60));
create or replace function public.lock_released_challenge() returns trigger language plpgsql set search_path='' as $$
begin
  if old.status='scheduled' and old.starts_at<=now() and
     (new.model_config_id,new.starts_at,new.ends_at,new.voting_ends_at,new.title,new.description,new.challenge_number,new.status,new.release_day) is distinct from
     (old.model_config_id,old.starts_at,old.ends_at,old.voting_ends_at,old.title,old.description,old.challenge_number,old.status,old.release_day) then
    raise exception 'released challenge rules are immutable';
  end if;
  return new;
end $$;
create or replace function public.reserve_release_groq_attempt(
 p_user uuid,p_guest uuid,p_challenge uuid,p_prompt_hash text,p_prompt_length integer,p_daily_cap integer,
 p_prompt_bound integer,p_request_limit integer,p_daily_token_limit integer,p_window_request_limit integer,p_window_token_limit integer,p_network_digest text
) returns jsonb language plpgsql set search_path='' as $$
declare c public.challenges;
begin
 if p_network_digest is null or p_network_digest !~ '^[a-f0-9]{64}$' or p_daily_cap not between 1 and 10 or p_request_limit not between 1 and 10 or p_daily_token_limit not between 1 and 40000 or p_window_request_limit not between 1 and 4 or p_window_token_limit not between 1 and 6500 then
   raise exception 'invalid release guard' using errcode='22023';
 end if;
 select ch.* into c from public.challenges ch join public.model_configs m on m.id=ch.model_config_id where ch.id=p_challenge and (ch.title='Public creative beta v1' or (ch.release_day is not null and m.provider='groq' and m.system_prompt_version='html-v2' and m.model_name='openai/gpt-oss-120b' and m.max_input_characters=600)) and ch.status='scheduled' and ch.starts_at<=now() and ch.ends_at>now();
 if not found then raise exception 'release challenge unavailable' using errcode='PT503'; end if;
 -- The insert and all quota/identity reservations commit atomically.
 insert into public.release_network_attempts(challenge_id,network_digest,expires_at) values(c.id,p_network_digest,c.ends_at+interval '24 hours');
 return public.reserve_groq_attempt(p_user,p_guest,p_challenge,p_prompt_hash,p_prompt_length,p_daily_cap,p_prompt_bound,p_request_limit,p_daily_token_limit,p_window_request_limit,p_window_token_limit);
end $$;
revoke all on function public.reserve_release_groq_attempt(uuid,uuid,uuid,text,integer,integer,integer,integer,integer,integer,integer,text) from public,anon,authenticated;
grant execute on function public.reserve_release_groq_attempt(uuid,uuid,uuid,text,integer,integer,integer,integer,integer,integer,integer,text) to service_role;
commit;
