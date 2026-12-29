begin;

-- Atomic UTC-day allocation cap. Browser roles cannot invoke either reserve RPC.
-- The Worker chooses the cap from its own bounded staging configuration.
create function public.reserve_attempt_with_quota(p_user uuid,p_guest uuid,p_challenge uuid,p_prompt_hash text,p_prompt_length integer,p_daily_cap integer)
returns public.attempts language plpgsql set search_path='' as $$
declare day date:=(now() at time zone 'UTC')::date; a public.attempts; n bigint;
begin
  if p_daily_cap is null or p_daily_cap not between 1 and 1000 then
    raise exception 'invalid daily generation capacity' using errcode='22023';
  end if;
  -- Serialize reservations across players, sessions and concurrent Worker instances.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('one-shot-daily-quota'),pg_catalog.hashtext(day::text));
  select generation_attempts into n from public.daily_usage where date=day;
  if coalesce(n,0)>=p_daily_cap then
    raise exception 'daily capacity reached' using errcode='PT429';
  end if;
  a:=public.reserve_attempt(p_user,p_guest,p_challenge,p_prompt_hash,p_prompt_length);
  return a;
end $$;

-- Queue deterministic attempt keys even if storage writes succeeded just
-- before a database callback failed. Queue consumers allow a 30-minute grace
-- period (longer than signed ticket validity), then check live references.
create or replace function public.queue_attempt_storage_deletion() returns trigger language plpgsql set search_path='' as $$
begin
  insert into public.storage_deletions(storage_key)
  values(coalesce(old.result_storage_key,'attempts/'||old.id::text||'.html'))
  on conflict(storage_key) do update set queued_at=greatest(public.storage_deletions.queued_at,excluded.queued_at);
  return old;
end $$;
create function public.queue_failed_attempt_storage() returns trigger language plpgsql set search_path='' as $$
begin
  if new.status in ('failed','expired') and old.status is distinct from new.status then
    insert into public.storage_deletions(storage_key)
    values(coalesce(old.result_storage_key,'attempts/'||new.id::text||'.html'))
    on conflict(storage_key) do update set queued_at=greatest(public.storage_deletions.queued_at,excluded.queued_at);
  end if;
  return new;
end $$;
create trigger failed_attempt_storage_deletion after update of status on public.attempts
for each row execute function public.queue_failed_attempt_storage();

-- A moderator decision applies to the EXACT title, description, tags and HTML
-- hash reviewed. A simultaneous owner edit must invalidate the old review.
create function public.moderate_project_checked(p_moderator uuid,p_project uuid,p_status text,p_snapshot jsonb)
returns boolean language plpgsql set search_path='' as $$
declare p public.projects; actual jsonb;
begin
  perform public.require_active(p_moderator);
  if not exists(select 1 from public.account_controls where user_id=p_moderator and role in ('admin','moderator')) then
    raise exception 'moderator required' using errcode='42501';
  end if;
  if p_status not in ('approved','rejected') or p_snapshot is null then raise exception 'invalid review' using errcode='22023'; end if;
  perform 1 from public.challenges c join public.projects p0 on p0.challenge_id=c.id where p0.id=p_project for update of c;
  select * into p from public.projects where id=p_project for update;
  if not found then raise exception 'project unavailable' using errcode='22023'; end if;
  select jsonb_build_object('projectId',p.id,'title',p.title,'description',p.description,'htmlHash',p.html_hash,
    'tags',coalesce((select jsonb_agg(pt.tag order by pt.tag) from public.project_tags pt where pt.project_id=p.id),'[]'::jsonb))
    into actual;
  if actual is distinct from p_snapshot then raise exception 'submission changed since review' using errcode='PT409'; end if;
  return public.moderate_project(p_moderator,p_project,p_status);
end $$;

revoke all on function public.reserve_attempt_with_quota(uuid,uuid,uuid,text,integer,integer) from public,anon,authenticated;
grant execute on function public.reserve_attempt_with_quota(uuid,uuid,uuid,text,integer,integer) to service_role;
revoke all on function public.queue_failed_attempt_storage() from public,anon,authenticated;
grant execute on function public.queue_failed_attempt_storage() to service_role;
revoke all on function public.moderate_project_checked(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.moderate_project_checked(uuid,uuid,text,jsonb) to service_role;
commit;
