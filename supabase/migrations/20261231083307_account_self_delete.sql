begin;
-- The public wrapper has no elevated privileges. Only the service Worker can
-- invoke it; the separate non-exposed helper has permission for auth tables.
create schema if not exists one_shot_private;
revoke all on schema one_shot_private from public,anon,authenticated;
grant usage on schema one_shot_private to service_role;
create function one_shot_private.delete_account(p_user uuid,p_session uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if p_user is null or p_session is null then raise exception 'fresh session required' using errcode='42501';end if;
  -- Lock the auth user and the profile, serializing FK writes and deletion.
  perform 1 from auth.users where id=p_user for update;
  if not found then raise exception 'fresh session required' using errcode='42501';end if;
  perform 1 from auth.sessions where id=p_session and user_id=p_user
    and created_at>=clock_timestamp()-interval '5 minutes' for update;
  if not found then raise exception 'fresh session required' using errcode='42501';end if;
  perform 1 from public.profiles where id=p_user for update;
  -- A claimed guest session may contain more than one daily attempt. Remove
  -- unclaimed results from that browser, not attempts owned by another user.
  perform 1 from public.guest_sessions where claimed_by=p_user for update;
  perform 1 from public.attempts a where a.user_id=p_user or
    (a.user_id is null and exists(select 1 from public.guest_sessions g where g.id=a.guest_session_id and g.claimed_by=p_user)) for update;
  if exists(select 1 from public.attempts a where (a.user_id=p_user or
    (a.user_id is null and exists(select 1 from public.guest_sessions g where g.id=a.guest_session_id and g.claimed_by=p_user)))
    and a.status in ('reserved','generating')) then
    raise exception 'generation in progress; try after completion' using errcode='P0001';
  end if;
  -- Existing attempt-delete triggers queue deterministic HTML keys. A later
  -- maintenance job waits 30m and checks every live reference before deletion.
  delete from public.attempts a where a.user_id is null and exists(
    select 1 from public.guest_sessions g where g.id=a.guest_session_id and g.claimed_by=p_user);
  delete from public.guest_sessions where claimed_by=p_user;
  -- Supabase supports auth.users deletion; auth sessions, identities, app
  -- profile, attempts, votes, reports, projects and review rows cascade.
  -- Provider reservations and short-lived network digests intentionally do
  -- not reference the account and must NOT be refunded by deleting it.
  delete from auth.users where id=p_user;
  if not found then raise exception 'account deletion failed' using errcode='P0001';end if;
  return jsonb_build_object('deleted',true);
end $$;
revoke all on function one_shot_private.delete_account(uuid,uuid) from public,anon,authenticated;
grant execute on function one_shot_private.delete_account(uuid,uuid) to service_role;
create function public.delete_own_account(p_user uuid,p_session uuid)
returns jsonb language sql set search_path='' as $$
  select one_shot_private.delete_account(p_user,p_session)
$$;
revoke all on function public.delete_own_account(uuid,uuid) from public,anon,authenticated;
grant execute on function public.delete_own_account(uuid,uuid) to service_role;
commit;
