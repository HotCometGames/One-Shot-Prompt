begin;
-- Reviewed static starter games are not fabricated competition attempts.
create table public.beta_starters (
  id text primary key check(id in ('starter-memory','starter-maze','starter-arcade')),
  title text not null, description text not null,
  enabled boolean not null default true
);
insert into public.beta_starters(id,title,description) values
 ('starter-memory','Memory Garden','Match pairs of cards.'),
 ('starter-maze','Maze Switch','Navigate the grid to reach the star.'),
 ('starter-arcade','Neon Catch','Move the ship and collect stars.');
create table public.beta_starter_votes (
  starter_id text not null references public.beta_starters(id),
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(starter_id,user_id)
);
create table public.beta_starter_reports (
  starter_id text not null references public.beta_starters(id),
  user_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check(reason in ('broken','inappropriate','accessibility','other')),
  created_at timestamptz not null default now(),
  primary key(starter_id,user_id)
);
-- Operator enrolls only individually approved accounts for one specific challenge;
-- no client role can self-enroll or read this eligibility list.
create table public.friends_beta_eligibility (
  user_id uuid not null references public.profiles(id) on delete cascade,
  challenge_id uuid not null references public.challenges(id),
  expires_at timestamptz not null,
  enabled boolean not null default true,
  primary key(user_id,challenge_id)
);
alter table public.beta_starters enable row level security;
alter table public.beta_starter_votes enable row level security;
alter table public.beta_starter_reports enable row level security;
alter table public.friends_beta_eligibility enable row level security;
revoke all on public.beta_starters,public.beta_starter_votes,public.beta_starter_reports,public.friends_beta_eligibility from public,anon,authenticated;
grant all on public.beta_starters,public.beta_starter_votes,public.beta_starter_reports,public.friends_beta_eligibility to service_role;
create function public.beta_starter_cards(p_user uuid default null)
returns table(id text,title text,description text,likes bigint,liked boolean)
language sql stable set search_path='' as $$
 select s.id,s.title,s.description,count(v.user_id),coalesce(bool_or(v.user_id=p_user),false)
 from public.beta_starters s left join public.beta_starter_votes v on v.starter_id=s.id
 where s.enabled group by s.id,s.title,s.description order by count(v.user_id) desc,s.id
$$;
create function public.beta_starter_vote(p_user uuid,p_starter text,p_liked boolean)
returns jsonb language plpgsql set search_path='' as $$
declare n bigint;
begin
 perform public.require_active(p_user);
 if p_liked is null or not exists(select 1 from public.beta_starters where id=p_starter and enabled) then raise exception 'starter unavailable' using errcode='22023';end if;
 if not exists(select 1 from public.profiles where id=p_user and username ~ '^[a-z0-9_]{3,20}$') then raise exception 'choose username' using errcode='42501';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('beta-starter:'||p_starter)::bigint);
 if p_liked then insert into public.beta_starter_votes(starter_id,user_id) values(p_starter,p_user) on conflict do nothing;
 else delete from public.beta_starter_votes where starter_id=p_starter and user_id=p_user; end if;
 select count(*) into n from public.beta_starter_votes where starter_id=p_starter;
 return jsonb_build_object('liked',p_liked,'likes',n);
end $$;
create function public.beta_starter_report(p_user uuid,p_starter text,p_reason text)
returns jsonb language plpgsql set search_path='' as $$
begin
 perform public.require_active(p_user);
 if not exists(select 1 from public.beta_starters where id=p_starter and enabled) or p_reason not in ('broken','inappropriate','accessibility','other') then raise exception 'invalid report' using errcode='22023';end if;
 insert into public.beta_starter_reports(starter_id,user_id,reason) values(p_starter,p_user,p_reason) on conflict(starter_id,user_id) do update set reason=excluded.reason;
 return jsonb_build_object('reported',true);
end $$;
revoke all on function public.beta_starter_cards(uuid),public.beta_starter_vote(uuid,text,boolean),public.beta_starter_report(uuid,text,text) from public,anon,authenticated;
grant execute on function public.beta_starter_cards(uuid),public.beta_starter_vote(uuid,text,boolean),public.beta_starter_report(uuid,text,text) to service_role;
-- Only the account owner can read their identity row directly. Approved
-- project usernames are served through the existing trusted Worker RPC.
drop policy profiles_read on public.profiles;
revoke select on public.profiles from anon,authenticated;
grant select(id,username) on public.profiles to authenticated;
create policy profiles_read_own on public.profiles for select to authenticated using(id=(select auth.uid()));
revoke select(user_id) on public.projects from anon,authenticated;
commit;
