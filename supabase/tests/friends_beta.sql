begin;
do $$
declare u1 uuid:=gen_random_uuid();u2 uuid:=gen_random_uuid();r jsonb;
begin
 if has_table_privilege('anon','public.beta_starters','SELECT') or has_table_privilege('authenticated','public.beta_starter_votes','INSERT') or has_table_privilege('authenticated','public.friends_beta_eligibility','SELECT') or has_function_privilege('authenticated','public.beta_starter_vote(uuid,text,boolean)','EXECUTE') or has_table_privilege('anon','public.profiles','SELECT') or has_column_privilege('authenticated','public.projects','user_id','SELECT') then raise exception 'unsafe grants'; end if;
 insert into auth.users(id,aud,role,email) values(u1,'authenticated','authenticated',u1||'@example.invalid'),(u2,'authenticated','authenticated',u2||'@example.invalid');
 perform public.update_profile(u1,'beta_player_1');perform public.update_profile(u2,'beta_player_2');
 r:=public.beta_starter_vote(u1,'starter-memory',true);if r->>'likes'<>'1' then raise exception 'first like failed';end if;
 r:=public.beta_starter_vote(u1,'starter-memory',true);if r->>'likes'<>'1' then raise exception 'duplicate counted';end if;
 r:=public.beta_starter_vote(u2,'starter-memory',true);if r->>'likes'<>'2' then raise exception 'second account vote failed';end if;
 r:=public.beta_starter_vote(u1,'starter-memory',false);if r->>'likes'<>'1' then raise exception 'unlike failed';end if;
 if (select liked from public.beta_starter_cards(u1) where id='starter-memory') or not (select liked from public.beta_starter_cards(u2) where id='starter-memory') then raise exception 'cross-account state failed';end if;
 if (select liked from public.beta_starter_cards(null) where id='starter-memory') then raise exception 'anonymous liked';end if;
 perform public.beta_starter_report(u2,'starter-memory','broken');
 if (select count(*) from public.beta_starter_reports where user_id=u2)<>1 then raise exception 'report missing';end if;
 update public.beta_starters set enabled=false where id='starter-memory';
 if exists(select 1 from public.beta_starter_cards(null) where id='starter-memory') then raise exception 'removed starter visible';end if;
 begin perform public.beta_starter_vote(u1,'starter-memory',true);raise exception 'disabled starter voted' using errcode='ZX001';exception when invalid_parameter_value then null;end;
end $$;
rollback;
