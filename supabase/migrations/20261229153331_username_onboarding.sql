begin;
-- Preserve all account UUIDs and legacy placeholders. Browser roles cannot
-- mutate profiles directly; only the verified Worker calls this existing RPC.
create or replace function public.update_profile(p_user uuid,p_username text)
returns public.profiles language plpgsql set search_path='' as $$
declare r public.profiles; candidate text; compact text;
begin
  perform public.require_active(p_user);
  if p_username is null or btrim(p_username) collate "C" !~ '^[A-Za-z0-9_]{3,20}$' then
    raise exception 'username must contain 3 to 20 ASCII letters, digits or underscores' using errcode='22023';
  end if;
  candidate:=lower(btrim(p_username) collate "C");
  compact:=replace(candidate,'_','');
  if candidate ~ '^(admin(istrator)?|moderator|mod|support|staff|official|system|root|help|comet|hotcometgames|oneshotprompt)(_|[0-9]|$)'
     or compact ~ '^(admin(istrator)?|moderator|mod|support|staff|official|system|root|help|comet|hotcometgames|oneshotprompt)[0-9]*$' then
    raise exception 'reserved username' using errcode='22023';
  end if;
  -- Existing UNIQUE username constraint serializes concurrent claims. All
  -- accepted values are canonical lowercase, so case variants collide.
  update public.profiles set username=candidate where id=p_user returning * into r;
  return r;
end $$;
revoke all on function public.update_profile(uuid,text) from public,anon,authenticated;
grant execute on function public.update_profile(uuid,text) to service_role;
commit;
