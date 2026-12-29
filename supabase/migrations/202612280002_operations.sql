begin;
-- All mutation RPCs are callable only by the trusted Worker/service role.
-- User IDs and guest IDs must be resolved from validated credentials by that Worker.

create function public.require_active(p_user uuid) returns void language plpgsql set search_path='' as $$
begin
  if p_user is null or not exists(select 1 from public.account_controls where user_id=p_user and account_status='active') then
    raise exception 'active account required' using errcode='42501';
  end if;
end $$;

create function public.update_profile(p_user uuid,p_username text) returns public.profiles language plpgsql set search_path='' as $$
declare r public.profiles;
begin
  perform public.require_active(p_user);
  update public.profiles set username=lower(trim(p_username)) where id=p_user returning * into r;
  return r;
end $$;

create function public.open_guest(p_token_hash text) returns public.guest_sessions language plpgsql set search_path='' as $$
declare r public.guest_sessions;
begin
  insert into public.guest_sessions(token_hash) values(p_token_hash) returning * into r;
  return r;
end $$;

create function public.current_challenge() returns table(id uuid,challenge_number integer,title text,description text,starts_at timestamptz,ends_at timestamptz,voting_ends_at timestamptz,prompt_limit integer)
language sql stable set search_path='' as $$
  select c.id,c.challenge_number,c.title,c.description,c.starts_at,c.ends_at,c.voting_ends_at,m.max_input_characters
  from public.challenges c join public.model_configs m on m.id=c.model_config_id
  where c.status='scheduled' and c.starts_at<=now() and c.ends_at>now()
  order by c.starts_at desc limit 1
$$;

create function public.reserve_attempt(p_user uuid,p_guest uuid,p_challenge uuid,p_prompt_hash text,p_prompt_length integer)
returns public.attempts language plpgsql set search_path='' as $$
declare c public.challenges; m public.model_configs; g public.guest_sessions; a public.attempts;
begin
  if (p_user is null) = (p_guest is null) then raise exception 'exactly one identity required'; end if;
  if p_user is not null then
    perform public.require_active(p_user);
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text||p_challenge::text,0));
  else
    select * into g from public.guest_sessions where id=p_guest for update;
    if not found or g.expires_at<=now() or g.claimed_by is not null then raise exception 'invalid guest session'; end if;
  end if;
  select * into c from public.challenges where id=p_challenge and status='scheduled' and starts_at<=now() and ends_at>now() for share;
  if not found then raise exception 'challenge closed'; end if;
  select * into m from public.model_configs where id=c.model_config_id;
  if p_prompt_length is null or p_prompt_length not between 1 and m.max_input_characters then raise exception 'invalid prompt length'; end if;
  insert into public.attempts(user_id,guest_session_id,challenge_id,prompt_hash,expires_at)
    values(p_user,p_guest,p_challenge,p_prompt_hash,case when p_guest is not null then g.expires_at end)
    returning * into a;
  insert into public.daily_usage(date,generation_attempts) values((now() at time zone 'UTC')::date,1)
    on conflict(date) do update set generation_attempts=public.daily_usage.generation_attempts+1;
  return a;
end $$;

-- The inference adapter must acquire this transition before dispatching any GPU work.
create function public.start_generation(p_attempt uuid) returns public.attempts language plpgsql set search_path='' as $$
declare a public.attempts;
begin
  update public.attempts set status='generating' where id=p_attempt and status='reserved'
    and (expires_at is null or expires_at>now()) returning * into a;
  if not found then raise exception 'attempt not reserved'; end if;
  return a;
end $$;

create function public.finish_generation(p_attempt uuid,p_success boolean,p_duration integer,p_hash text default null,p_key text default null,p_bytes integer default null)
returns public.attempts language plpgsql set search_path='' as $$
declare a public.attempts; m public.model_configs;
begin
  select * into a from public.attempts where id=p_attempt for update;
  if not found then raise exception 'unknown attempt'; end if;
  if a.status in ('completed','failed') then return a; end if;
  if a.status<>'generating' or (a.expires_at is not null and a.expires_at<=now()) then raise exception 'attempt not active'; end if;
  select mc.* into m from public.model_configs mc join public.challenges c on c.model_config_id=mc.id where c.id=a.challenge_id;
  if p_duration is null or p_duration<0 then raise exception 'invalid duration'; end if;
  if p_success and (p_duration>m.max_generation_seconds or p_bytes is null or p_bytes not between 1 and m.max_html_bytes
      or p_hash is null or p_hash !~ '^[a-f0-9]{64}$' or p_key is null or p_key <> 'attempts/'||p_attempt::text||'.html') then
    raise exception 'invalid generation result';
  end if;
  update public.attempts set status=case when p_success then 'completed' else 'failed' end,
    completed_at=now(),generation_duration=p_duration,result_hash=case when p_success then p_hash end,
    result_storage_key=case when p_success then p_key end,result_size_bytes=case when p_success then p_bytes end
    where id=p_attempt returning * into a;
  insert into public.daily_usage(date,successful_generations,failed_generations,total_gpu_seconds,total_html_bytes)
    values((now() at time zone 'UTC')::date,case when p_success then 1 else 0 end,case when p_success then 0 else 1 end,p_duration,case when p_success then p_bytes else 0 end)
    on conflict(date) do update set successful_generations=public.daily_usage.successful_generations+excluded.successful_generations,
      failed_generations=public.daily_usage.failed_generations+excluded.failed_generations,total_gpu_seconds=public.daily_usage.total_gpu_seconds+excluded.total_gpu_seconds,
      total_html_bytes=public.daily_usage.total_html_bytes+excluded.total_html_bytes;
  return a;
end $$;

create function public.normalize_tags(p_tags text[]) returns text[] language sql immutable set search_path='' as $$
  select coalesce(array_agg(t order by t),'{}'::text[]) from (
    select distinct trim(left(regexp_replace(lower(x),'[^a-z0-9 -]','','g'),24)) as t from unnest(coalesce(p_tags,'{}'::text[])) x
  ) s where t ~ '^[a-z0-9][a-z0-9 -]{0,23}$'
$$;

create function public.save_draft(p_user uuid,p_guest uuid,p_challenge uuid,p_title text,p_description text,p_tags text[])
returns public.attempts language plpgsql set search_path='' as $$
declare a public.attempts; tags text[];
begin
  if (p_user is null)=(p_guest is null) then raise exception 'exactly one identity required'; end if;
  if p_user is not null then perform public.require_active(p_user); end if;
  tags:=public.normalize_tags(p_tags);
  if cardinality(tags)>5 then raise exception 'maximum five tags'; end if;
  if p_title is null or p_description is null or char_length(trim(p_title))>60 or char_length(trim(p_description))>240 then raise exception 'invalid metadata'; end if;
  update public.attempts a0 set draft_title=trim(p_title),draft_description=trim(p_description),draft_tags=tags
    where a0.challenge_id=p_challenge and a0.status='completed' and (
      (p_user is not null and a0.user_id=p_user) or
      (p_guest is not null and a0.user_id is null and a0.guest_session_id=p_guest and a0.expires_at>now()
        and exists(select 1 from public.guest_sessions g where g.id=p_guest and g.claimed_by is null and g.expires_at>now()))
    ) returning * into a;
  if not found then raise exception 'completed attempt not found'; end if;
  return a;
end $$;

-- Claim only the specified completed attempt, never replace an account's shot.
-- Worker resolves p_guest by validating the original signed cookie.
create function public.claim_guest(p_user uuid,p_guest uuid,p_challenge uuid) returns jsonb language plpgsql set search_path='' as $$
declare g public.guest_sessions; a public.attempts; existing public.attempts;
begin
  perform public.require_active(p_user);
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text||p_challenge::text,0));
  select * into g from public.guest_sessions where id=p_guest for update;
  if not found or g.expires_at<=now() or (g.claimed_by is not null and g.claimed_by<>p_user) then raise exception 'invalid guest session'; end if;
  select * into existing from public.attempts where user_id=p_user and challenge_id=p_challenge;
  if found then
    if existing.guest_session_id=p_guest then return jsonb_build_object('status','claimed','attempt_id',existing.id); end if;
    return jsonb_build_object('status','conflict','attempt_id',existing.id);
  end if;
  if g.claimed_by is not null then raise exception 'guest already claimed'; end if;
  select * into a from public.attempts where guest_session_id=p_guest and challenge_id=p_challenge and user_id is null and status='completed' and expires_at>now() for update;
  if not found then raise exception 'no claimable result'; end if;
  update public.attempts set user_id=p_user,expires_at=null where id=a.id;
  update public.guest_sessions set claimed_by=p_user where id=p_guest;
  return jsonb_build_object('status','claimed','attempt_id',a.id);
end $$;

-- Save only verified generation output, with storage reference copied from attempt.
-- The trusted adapter must first make the object durable and verify its hash.
create function public.save_project(p_user uuid,p_challenge uuid) returns public.projects language plpgsql set search_path='' as $$
declare a public.attempts; p public.projects;
begin
  perform public.require_active(p_user);
  perform 1 from public.challenges where id=p_challenge for update;
  perform public.finalize_challenge(p_challenge);
  select * into a from public.attempts where user_id=p_user and challenge_id=p_challenge and status='completed' for update;
  if not found then raise exception 'no completed owned attempt'; end if;
  if char_length(a.draft_title)=0 or char_length(a.draft_description)=0 then raise exception 'title and description required'; end if;
  insert into public.projects(user_id,challenge_id,attempt_id,title,description,html_storage_key,html_size_bytes,html_hash)
    values(p_user,p_challenge,a.id,a.draft_title,a.draft_description,a.result_storage_key,a.result_size_bytes,a.result_hash)
    on conflict(attempt_id) do update set title=excluded.title,description=excluded.description,
      moderation_status='pending',visibility='private'
    where (projects.title,projects.description) is distinct from (excluded.title,excluded.description)
      or exists(select 1 from unnest(a.draft_tags) x where not exists(select 1 from public.project_tags pt where pt.project_id=projects.id and pt.tag=x))
      or exists(select 1 from public.project_tags pt where pt.project_id=projects.id and not(pt.tag=any(a.draft_tags)))
    returning * into p;
  if not found then select * into p from public.projects where attempt_id=a.id; return p; end if;
  delete from public.project_tags where project_id=p.id;
  insert into public.project_tags(project_id,tag) select p.id,unnest(a.draft_tags);
  insert into public.project_stats(project_id) values(p.id) on conflict do nothing;
  return p;
end $$;

-- Approval is a separate privileged action. Publication cannot bypass moderation.
create function public.publish_project(p_user uuid,p_project uuid) returns public.projects language plpgsql set search_path='' as $$
declare p public.projects;
begin
  perform public.require_active(p_user);
  perform 1 from public.challenges c join public.projects p0 on p0.challenge_id=c.id where p0.id=p_project for update of c;
  select * into p from public.projects where id=p_project and user_id=p_user for update;
  if not found then raise exception 'project not found'; end if;
  if p.moderation_status<>'approved' then raise exception 'moderation approval required'; end if;
  perform public.finalize_challenge(p.challenge_id);
  if p.visibility='public' then return p; end if;
  update public.projects set visibility='public',published_at=now() where id=p.id returning * into p;
  insert into public.daily_usage(date,published_projects) values((now() at time zone 'UTC')::date,1)
    on conflict(date) do update set published_projects=public.daily_usage.published_projects+1;
  return p;
end $$;

create function public.sync_vote_stats() returns trigger language plpgsql set search_path='' as $$
begin
  if tg_op='INSERT' then
    update public.project_stats set total_likes=total_likes+1,updated_at=now() where project_id=new.project_id;
    return new;
  else
    update public.project_stats set total_likes=greatest(0,total_likes-1),updated_at=now() where project_id=old.project_id;
    return old;
  end if;
end $$;
create trigger votes_stats after insert or delete on public.votes for each row execute function public.sync_vote_stats();

-- Desired state, not toggle: retries cannot accidentally reverse a vote.
create function public.set_vote(p_user uuid,p_project uuid,p_liked boolean) returns jsonb language plpgsql set search_path='' as $$
declare c public.challenges; p public.projects; n bigint;
begin
  perform public.require_active(p_user);
  if p_liked is null then raise exception 'liked required'; end if;
  select c0.* into c from public.challenges c0 join public.projects p0 on p0.challenge_id=c0.id where p0.id=p_project for update of c0;
  select * into p from public.projects where id=p_project and visibility='public' and moderation_status='approved' for share;
  if not found then raise exception 'project unavailable'; end if;
  if c.voting_ends_at<=now() and c.finalized_at is null then raise exception 'daily results are being finalized; retry shortly'; end if;
  if p_liked then insert into public.votes(user_id,project_id) values(p_user,p_project) on conflict do nothing;
  else delete from public.votes where user_id=p_user and project_id=p_project; end if;
  select total_likes into n from public.project_stats where project_id=p_project;
  return jsonb_build_object('liked',p_liked,'likes',n);
end $$;

create function public.record_play(p_project uuid,p_visitor_hash text) returns boolean language plpgsql set search_path='' as $$
declare c public.challenges;
begin
  select c0.* into c from public.challenges c0 join public.projects p on p.challenge_id=c0.id where p.id=p_project for update of c0;
  if not exists(select 1 from public.projects where id=p_project and visibility='public' and moderation_status='approved') then return false; end if;
  if c.voting_ends_at<=now() and c.finalized_at is null then return false; end if;
  insert into public.play_receipts(project_id,visitor_hash,played_on) values(p_project,p_visitor_hash,(now() at time zone 'UTC')::date) on conflict do nothing;
  if not found then return false; end if;
  update public.project_stats set total_plays=total_plays+1,updated_at=now() where project_id=p_project;
  return true;
end $$;

create function public.finalize_challenge(p_challenge uuid) returns boolean language plpgsql set search_path='' as $$
declare c public.challenges;
begin
  select * into c from public.challenges where id=p_challenge for update;
  if not found or c.status<>'scheduled' or c.voting_ends_at>now() then return false; end if;
  if c.finalized_at is not null then return true; end if;
  insert into public.leaderboard_snapshots(challenge_id,project_id,final_rank,likes_at_close,plays_at_close)
    select p_challenge,p.id,row_number() over(order by s.total_likes desc,p.published_at asc,p.id asc),s.total_likes,s.total_plays
    from public.projects p join public.project_stats s on s.project_id=p.id
    where p.challenge_id=p_challenge and p.visibility='public' and p.moderation_status='approved' and p.published_at<=c.voting_ends_at;
  update public.challenges set finalized_at=now() where id=p_challenge;
  return true;
end $$;

create function public.report_project(p_user uuid,p_project uuid,p_reason text) returns uuid language plpgsql set search_path='' as $$
declare r uuid;
begin
  perform public.require_active(p_user);
  if not exists(select 1 from public.projects where id=p_project and visibility='public' and moderation_status='approved') then raise exception 'project unavailable'; end if;
  insert into public.reports(project_id,reporter_id,reason) values(p_project,p_user,trim(p_reason))
    on conflict(project_id,reporter_id) do nothing returning id into r;
  if r is null then select id into r from public.reports where project_id=p_project and reporter_id=p_user; end if;
  return r;
end $$;

-- Queue object cleanup even for account cascades; never delete an attempt to retry.
create function public.queue_attempt_storage_deletion() returns trigger language plpgsql set search_path='' as $$
begin
  if old.result_storage_key is not null then insert into public.storage_deletions(storage_key) values(old.result_storage_key) on conflict do nothing; end if;
  return old;
end $$;
create trigger attempt_storage_deletion before delete on public.attempts for each row execute function public.queue_attempt_storage_deletion();

create function public.delete_project(p_user uuid,p_project uuid) returns boolean language plpgsql set search_path='' as $$
declare p public.projects;
begin
  perform public.require_active(p_user);
  perform 1 from public.challenges c join public.projects p0 on p0.challenge_id=c.id where p0.id=p_project for update of c;
  select * into p from public.projects where id=p_project and user_id=p_user for update;
  if not found then return false; end if;
  perform public.finalize_challenge(p.challenge_id);
  delete from public.projects where id=p.id;
  insert into public.storage_deletions(storage_key) values(p.html_storage_key) on conflict do nothing;
  update public.attempts set status='expired',result_storage_key=null,result_hash=null,result_size_bytes=null,draft_title='',draft_description='',draft_tags='{}' where id=p.attempt_id;
  return true;
end $$;

create function public.maintenance() returns void language plpgsql set search_path='' as $$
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
      and a.created_at+make_interval(secs=>m.max_generation_seconds+120)<now();
end $$;

create function public.reconcile_likes() returns void language plpgsql set search_path='' as $$
begin
  -- Run separately from maintenance to avoid challenge/table lock inversion.
  lock table public.votes in share mode;
  update public.project_stats s set total_likes=(select count(*) from public.votes v where v.project_id=s.project_id),
    recent_likes=(select count(*) from public.votes v where v.project_id=s.project_id and v.created_at>=now()-interval '24 hours'),updated_at=now();
end $$;

-- Prevent any config changes after a released challenge references it.
create function public.lock_model_config() returns trigger language plpgsql set search_path='' as $$
begin
  if exists(select 1 from public.challenges c where c.model_config_id=old.id and c.status='scheduled' and c.starts_at<=now()) then
    raise exception 'released model configuration is immutable';
  end if;
  if tg_op='DELETE' then return old; end if; return new;
end $$;
create trigger immutable_model_config before update or delete on public.model_configs for each row execute function public.lock_model_config();

create function public.lock_released_challenge() returns trigger language plpgsql set search_path='' as $$
begin
  if old.status='scheduled' and old.starts_at<=now() and
     (new.model_config_id,new.starts_at,new.ends_at,new.voting_ends_at,new.title,new.description,new.challenge_number,new.status) is distinct from
     (old.model_config_id,old.starts_at,old.ends_at,old.voting_ends_at,old.title,old.description,old.challenge_number,old.status) then
    raise exception 'released challenge rules are immutable';
  end if;
  return new;
end $$;
create trigger immutable_challenge before update on public.challenges for each row execute function public.lock_released_challenge();

-- Supabase grants EXECUTE to PUBLIC by default. Explicitly remove it for every RPC.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname=any(array['require_active','update_profile','open_guest','current_challenge','reserve_attempt','start_generation','finish_generation','normalize_tags','save_draft','claim_guest','save_project','publish_project','sync_vote_stats','set_vote','record_play','finalize_challenge','report_project','queue_attempt_storage_deletion','delete_project','maintenance','reconcile_likes','lock_model_config','lock_released_challenge'])
  loop
    execute format('revoke all on function %s from public,anon,authenticated',f.signature);
    execute format('grant execute on function %s to service_role',f.signature);
  end loop;
end $$;
commit;
