-- Disposable test database only.
begin;
do $$
declare u1 uuid:=gen_random_uuid();u2 uuid:=gen_random_uuid();original text; p public.profiles; name text;
begin
 if has_function_privilege('authenticated','public.update_profile(uuid,text)','EXECUTE')
    or has_function_privilege('anon','public.update_profile(uuid,text)','EXECUTE')
    or has_table_privilege('authenticated','public.profiles','UPDATE')
    or not has_function_privilege('service_role','public.update_profile(uuid,text)','EXECUTE') then
    raise exception 'unsafe profile grants';
 end if;
 insert into auth.users(id,aud,role,email) values(u1,'authenticated','authenticated',u1||'@example.invalid'),(u2,'authenticated','authenticated',u2||'@example.invalid');
 select username into original from public.profiles where id=u2;
 if original !~ '^player_[a-f0-9]{32}$' then raise exception 'unexpected bootstrap username'; end if;
 p:=public.update_profile(u1,' Cool_Player ');
 if p.id<>u1 or p.username<>'cool_player' then raise exception 'canonical name or id failed';end if;
 begin
   perform public.update_profile(u2,'COOL_PLAYER');
   raise exception 'collision accepted' using errcode='ZX001';
 exception when unique_violation then null; end;
 foreach name in array array['ab','éabc','admin','a_d_m_i_n','official_1','bad name',repeat('a',21),null] loop
   begin
     perform public.update_profile(u1,name);
     raise exception 'invalid name accepted' using errcode='ZX001';
   exception when invalid_parameter_value then null; end;
 end loop;
 if (select username from public.profiles where id=u2)<>original then raise exception 'other account changed';end if;
 p:=public.update_profile(u1,'new_name');
 if p.id<>u1 or p.username<>'new_name' then raise exception 'rename failed';end if;
 update public.account_controls set account_status='suspended' where user_id=u1;
 begin
   perform public.update_profile(u1,'valid_again');
   raise exception 'suspended account renamed' using errcode='ZX001';
 exception when insufficient_privilege then null;end;
end $$;
rollback;
