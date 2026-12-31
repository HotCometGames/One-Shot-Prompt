begin;
-- Short-lived keyed network digests, not IP addresses; prevent cookie reset
-- from granting another attempt. The trusted Worker normalizes IPv6 /64.
create table public.release_network_attempts(
 challenge_id uuid not null references public.challenges(id),
 network_digest text not null check(network_digest ~ '^[a-f0-9]{64}$'),
 expires_at timestamptz not null,
 primary key(challenge_id,network_digest)
);
alter table public.release_network_attempts enable row level security;
revoke all on public.release_network_attempts from public,anon,authenticated;
grant all on public.release_network_attempts to service_role;
create function public.reserve_release_groq_attempt(
 p_user uuid,p_guest uuid,p_challenge uuid,p_prompt_hash text,p_prompt_length integer,p_daily_cap integer,
 p_prompt_bound integer,p_request_limit integer,p_daily_token_limit integer,p_window_request_limit integer,p_window_token_limit integer,p_network_digest text
) returns jsonb language plpgsql set search_path='' as $$
declare c public.challenges;
begin
 if p_network_digest is null or p_network_digest !~ '^[a-f0-9]{64}$' or p_daily_cap not between 1 and 10 or p_request_limit not between 1 and 10 or p_daily_token_limit not between 1 and 40000 or p_window_request_limit not between 1 and 4 or p_window_token_limit not between 1 and 6500 then
   raise exception 'invalid release guard' using errcode='22023';
 end if;
 select * into c from public.challenges where id=p_challenge and title='Public creative beta v1' and status='scheduled' and starts_at<=now() and ends_at>now();
 if not found then raise exception 'release challenge unavailable' using errcode='PT503'; end if;
 -- The insert and all quota/identity reservations commit atomically.
 insert into public.release_network_attempts(challenge_id,network_digest,expires_at) values(c.id,p_network_digest,c.ends_at+interval '24 hours');
 return public.reserve_groq_attempt(p_user,p_guest,p_challenge,p_prompt_hash,p_prompt_length,p_daily_cap,p_prompt_bound,p_request_limit,p_daily_token_limit,p_window_request_limit,p_window_token_limit);
end $$;
revoke all on function public.reserve_release_groq_attempt(uuid,uuid,uuid,text,integer,integer,integer,integer,integer,integer,integer,text) from public,anon,authenticated;
grant execute on function public.reserve_release_groq_attempt(uuid,uuid,uuid,text,integer,integer,integer,integer,integer,integer,integer,text) to service_role;
create function public.purge_expired_release_networks() returns bigint language plpgsql set search_path='' as $$
declare n bigint;
begin
 delete from public.release_network_attempts r using public.challenges c
 where r.challenge_id=c.id and r.expires_at<=now() and c.ends_at<=now();
 get diagnostics n=row_count;return n;
end $$;
revoke all on function public.purge_expired_release_networks() from public,anon,authenticated;
grant execute on function public.purge_expired_release_networks() to service_role;
create table public.release_removal_requests(
 user_id uuid primary key references public.profiles(id) on delete cascade,
 requested_at timestamptz not null default now()
);
alter table public.release_removal_requests enable row level security;
revoke all on public.release_removal_requests from public,anon,authenticated;
grant all on public.release_removal_requests to service_role;
create function public.request_release_removal(p_user uuid) returns jsonb language plpgsql set search_path='' as $$
begin
 if p_user is null or not exists(select 1 from public.profiles where id=p_user) then raise exception 'account required' using errcode='42501'; end if;
 insert into public.release_removal_requests(user_id) values(p_user) on conflict do nothing;
 return jsonb_build_object('requested',true);
end $$;
revoke all on function public.request_release_removal(uuid) from public,anon,authenticated;
grant execute on function public.request_release_removal(uuid) to service_role;
commit;
