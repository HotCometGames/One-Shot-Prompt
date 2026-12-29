begin;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,40}$'),
  avatar_url text,
  created_at timestamptz not null default now()
);
-- Keep administrative fields separate from publicly readable profiles.
create table public.account_controls (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  role text not null default 'player' check (role in ('player','moderator','admin')),
  account_status text not null default 'active' check (account_status in ('active','suspended'))
);
create table public.model_configs (
  id uuid primary key default gen_random_uuid(),
  model_name text not null,
  model_revision text not null,
  system_prompt_version text not null,
  max_input_characters integer not null check (max_input_characters > 0),
  max_output_tokens integer not null check (max_output_tokens > 0),
  max_html_bytes integer not null check (max_html_bytes > 0),
  max_generation_seconds integer not null check (max_generation_seconds > 0)
);
create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  challenge_number integer not null unique check (challenge_number > 0),
  title text not null,
  description text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  voting_ends_at timestamptz not null,
  model_config_id uuid not null references public.model_configs(id),
  status text not null default 'scheduled' check (status in ('draft','scheduled','cancelled')),
  finalized_at timestamptz,
  check (starts_at < ends_at and ends_at <= voting_ends_at),
  exclude using gist (tstzrange(starts_at,ends_at,'[)') with &&) where (status = 'scheduled')
);
create table public.guest_sessions (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  claimed_by uuid references public.profiles(id) on delete set null,
  check (expires_at > created_at)
);
create table public.attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  guest_session_id uuid references public.guest_sessions(id) on delete set null,
  challenge_id uuid not null references public.challenges(id),
  prompt_hash text not null check (prompt_hash ~ '^[a-f0-9]{64}$'),
  status text not null default 'reserved' check (status in ('reserved','generating','completed','failed','expired')),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  generation_duration integer check (generation_duration >= 0),
  result_hash text check (result_hash ~ '^[a-f0-9]{64}$'),
  result_storage_key text unique,
  result_size_bytes integer check (result_size_bytes > 0),
  expires_at timestamptz,
  draft_title text not null default '' check (char_length(draft_title) <= 60),
  draft_description text not null default '' check (char_length(draft_description) <= 240),
  draft_tags text[] not null default '{}' check (cardinality(draft_tags) <= 5),
  check (user_id is not null or guest_session_id is not null),
  check (status <> 'completed' or (completed_at is not null and result_hash is not null and result_storage_key is not null and result_size_bytes is not null))
);
create unique index one_user_attempt on public.attempts(user_id,challenge_id) where user_id is not null;
create unique index one_guest_attempt on public.attempts(guest_session_id,challenge_id) where guest_session_id is not null;
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique default replace(gen_random_uuid()::text,'-',''),
  user_id uuid not null references public.profiles(id) on delete cascade,
  challenge_id uuid not null references public.challenges(id),
  attempt_id uuid not null unique references public.attempts(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 60),
  description text not null check (char_length(trim(description)) between 1 and 240),
  html_storage_key text not null unique,
  html_size_bytes integer not null check (html_size_bytes > 0),
  html_hash text not null check (html_hash ~ '^[a-f0-9]{64}$'),
  visibility text not null default 'private' check (visibility in ('private','public')),
  moderation_status text not null default 'pending' check (moderation_status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  published_at timestamptz,
  check (visibility <> 'public' or published_at is not null)
);
create table public.project_tags (
  project_id uuid not null references public.projects(id) on delete cascade,
  tag text not null check (tag ~ '^[a-z0-9][a-z0-9 -]{0,23}$' and tag = trim(tag)),
  primary key(project_id,tag)
);
create table public.votes (
  user_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(user_id,project_id)
);
create table public.project_stats (
  project_id uuid primary key references public.projects(id) on delete cascade,
  total_likes bigint not null default 0 check (total_likes >= 0),
  total_plays bigint not null default 0 check (total_plays >= 0),
  recent_likes bigint not null default 0 check (recent_likes >= 0),
  updated_at timestamptz not null default now()
);
create table public.leaderboard_snapshots (
  challenge_id uuid not null references public.challenges(id),
  project_id uuid not null references public.projects(id) on delete cascade,
  final_rank bigint not null check (final_rank > 0),
  likes_at_close bigint not null,
  plays_at_close bigint not null,
  finalized_at timestamptz not null default now(),
  primary key(challenge_id,project_id),
  unique(challenge_id,final_rank)
);
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check (char_length(trim(reason)) between 1 and 500),
  status text not null default 'open' check (status in ('open','resolved','dismissed')),
  created_at timestamptz not null default now(),
  unique(project_id,reporter_id)
);
create table public.daily_usage (
  date date primary key,
  generation_attempts bigint not null default 0,
  successful_generations bigint not null default 0,
  failed_generations bigint not null default 0,
  published_projects bigint not null default 0,
  new_accounts bigint not null default 0,
  total_gpu_seconds bigint not null default 0,
  total_html_bytes bigint not null default 0
);
-- One play per trusted pseudonymous visitor per UTC day per project.
create table public.play_receipts (
  project_id uuid not null references public.projects(id) on delete cascade,
  visitor_hash text not null check (visitor_hash ~ '^[a-f0-9]{64}$'),
  played_on date not null,
  primary key(project_id,visitor_hash,played_on)
);
-- Durable deletion queue; storage adapter must process and acknowledge keys.
create table public.storage_deletions (
  storage_key text primary key,
  queued_at timestamptz not null default now()
);
create index challenges_start_idx on public.challenges(starts_at desc) where status='scheduled';
create index projects_feed_idx on public.projects(published_at desc,id) where visibility='public' and moderation_status='approved';
create index projects_challenge_idx on public.projects(challenge_id,published_at);
create index projects_owner_idx on public.projects(user_id,created_at desc);
create index tags_lookup_idx on public.project_tags(tag,project_id);
create index votes_project_idx on public.votes(project_id,created_at desc);
create index stats_likes_idx on public.project_stats(total_likes desc,project_id);
create index snapshots_project_idx on public.leaderboard_snapshots(project_id);
create index guests_expiry_idx on public.guest_sessions(expires_at);
create index attempts_expiry_idx on public.attempts(expires_at) where expires_at is not null;
create index plays_expiry_idx on public.play_receipts(played_on);
create index reports_status_idx on public.reports(status,created_at);

-- Explicit deny-by-default; even owners cannot mutate table rows directly.
do $$
declare t text;
begin
  foreach t in array array['profiles','account_controls','model_configs','challenges','guest_sessions','attempts','projects','project_tags','votes','project_stats','leaderboard_snapshots','reports','daily_usage','play_receipts','storage_deletions']
  loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public, anon, authenticated',t);
    execute format('grant all on public.%I to service_role',t);
  end loop;
end $$;
grant select on public.profiles to anon, authenticated;
create policy profiles_read on public.profiles for select to anon, authenticated using (true);
grant select on public.challenges to anon, authenticated;
create policy challenges_released on public.challenges for select to anon, authenticated using (status='scheduled' and starts_at<=now());
grant select on public.model_configs to anon, authenticated;
create policy configs_released on public.model_configs for select to anon, authenticated using (
  exists(select 1 from public.challenges c where c.model_config_id=model_configs.id and c.starts_at<=now() and c.status='scheduled')
);
-- Storage keys and raw attempt metadata are not granted to browser roles.
grant select(id,slug,user_id,challenge_id,title,description,visibility,moderation_status,created_at,published_at) on public.projects to anon,authenticated;
create policy projects_visible on public.projects for select to anon, authenticated using (
  user_id=(select auth.uid()) or (visibility='public' and moderation_status='approved')
);
grant select on public.project_tags, public.project_stats, public.leaderboard_snapshots to anon,authenticated;
create policy tags_visible on public.project_tags for select to anon,authenticated using (exists(select 1 from public.projects p where p.id=project_id));
create policy stats_visible on public.project_stats for select to anon,authenticated using (exists(select 1 from public.projects p where p.id=project_id));
create policy snapshots_visible on public.leaderboard_snapshots for select to anon,authenticated using (exists(select 1 from public.projects p where p.id=project_id and p.visibility='public' and p.moderation_status='approved'));
grant select on public.votes,public.reports to authenticated;
create policy own_votes on public.votes for select to authenticated using (user_id=(select auth.uid()));
create policy own_reports on public.reports for select to authenticated using (reporter_id=(select auth.uid()));

create function public.bootstrap_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.profiles(id,username) values(new.id,'player_'||replace(new.id::text,'-','')::text)
  on conflict(id) do nothing;
  insert into public.account_controls(user_id) values(new.id) on conflict do nothing;
  insert into public.daily_usage(date,new_accounts) values((now() at time zone 'UTC')::date,1)
    on conflict(date) do update set new_accounts=public.daily_usage.new_accounts+1;
  return new;
end $$;
-- UUID-derived name fits validation without exposing Google profile/email.
revoke all on function public.bootstrap_profile() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.bootstrap_profile();
-- Support projects with users already present before this migration.
insert into public.profiles(id,username) select id,'player_'||replace(id::text,'-','') from auth.users on conflict(id) do nothing;
insert into public.account_controls(user_id) select id from public.profiles on conflict do nothing;
commit;
