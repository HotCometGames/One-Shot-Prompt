-- Run ONLY against a fresh disposable local/test Supabase DB after migrations.
-- psql -v ON_ERROR_STOP=1 -f supabase/tests/foundation.sql
begin;
do $$
declare u1 uuid:=gen_random_uuid(); u2 uuid:=gen_random_uuid(); g public.guest_sessions;
  cfg uuid; ch uuid; a public.attempts; b public.attempts; p public.projects; result jsonb; n bigint;
begin
  if has_table_privilege('anon','public.votes','INSERT') or has_table_privilege('authenticated','public.project_stats','UPDATE')
    or has_table_privilege('authenticated','public.account_controls','UPDATE')
    or has_function_privilege('authenticated','public.claim_guest(uuid,uuid,uuid)','EXECUTE')
    or has_function_privilege('anon','public.reserve_attempt(uuid,uuid,uuid,text,integer)','EXECUTE')
    or has_column_privilege('anon','public.projects','html_storage_key','SELECT') then
    raise exception 'unsafe grants';
  end if;
  insert into auth.users(id,aud,role,email) values(u1,'authenticated','authenticated',u1||'@example.invalid'),(u2,'authenticated','authenticated',u2||'@example.invalid');
  if (select count(*) from public.profiles where id in (u1,u2))<>2 then raise exception 'profile bootstrap failed';end if;
  insert into public.model_configs(model_name,model_revision,system_prompt_version,max_input_characters,max_output_tokens,max_html_bytes,max_generation_seconds)
    values('test-only','test','test',1000,1000,50000,60) returning id into cfg;
  insert into public.challenges(challenge_number,title,description,starts_at,ends_at,voting_ends_at,model_config_id,status)
    values(999999,'Test challenge','Test only',now()-interval '2 hours',now()+interval '1 hour',now()+interval '2 hours',cfg,'scheduled') returning id into ch;
  g:=public.open_guest(repeat('a',64));
  a:=public.reserve_attempt(null,g.id,ch,repeat('b',64),5);
  begin
    perform public.reserve_attempt(null,g.id,ch,repeat('b',64),5);
    raise exception 'duplicate guest attempt allowed';
  exception when unique_violation then null; end;
  a:=public.start_generation(a.id);
  a:=public.finish_generation(a.id,true,5,repeat('c',64),'attempts/'||a.id||'.html',100);
  a:=public.save_draft(null,g.id,ch,'Test','Test description',array['Game','game','Puzzle']);
  if cardinality(a.draft_tags)<>2 then raise exception 'tag normalization failed';end if;
  result:=public.claim_guest(u1,g.id,ch);
  if result->>'status'<>'claimed' then raise exception 'guest claim failed';end if;
  result:=public.claim_guest(u1,g.id,ch);
  if result->>'status'<>'claimed' then raise exception 'claim not idempotent';end if;
  begin
    perform public.reserve_attempt(u1,null,ch,repeat('d',64),5);
    raise exception 'claimed account received another shot';
  exception when unique_violation then null; end;
  b:=public.reserve_attempt(u2,null,ch,repeat('d',64),5);
  -- User 2 cannot claim user 1's guest session.
  begin
    perform public.claim_guest(u2,g.id,ch);
    raise exception 'CROSS_CLAIM_ACCEPTED' using errcode='ZX001';
  exception when raise_exception then null; end;
  -- A second guest cannot displace user 2's existing attempt.
  g:=public.open_guest(repeat('e',64));
  a:=public.reserve_attempt(null,g.id,ch,repeat('b',64),5);
  a:=public.start_generation(a.id);
  a:=public.finish_generation(a.id,true,5,repeat('f',64),'attempts/'||a.id||'.html',100);
  result:=public.claim_guest(u2,g.id,ch);
  if result->>'status'<>'conflict' or result->>'attempt_id'<>b.id::text then raise exception 'existing account attempt lost';end if;
  p:=public.save_project(u1,ch);
  if p.moderation_status<>'pending' or p.visibility<>'private' then raise exception 'unsafe initial publication';end if;
  begin
    perform public.publish_project(u1,p.id);
    raise exception 'UNAPPROVED_PUBLISH_ACCEPTED' using errcode='ZX001';
  exception when raise_exception then null; end;
  update public.account_controls set role='moderator' where user_id=u2;
  perform public.moderate_project(u2,p.id,'approved');
  p:=public.publish_project(u1,p.id);
  perform public.set_vote(u2,p.id,true);
  perform public.set_vote(u2,p.id,true);
  select total_likes into n from public.project_stats where project_id=p.id;
  if n<>1 then raise exception 'duplicate like';end if;
  perform public.set_vote(u2,p.id,false);
  select total_likes into n from public.project_stats where project_id=p.id;
  if n<>0 then raise exception 'unlike failed';end if;
  perform public.record_play(p.id,repeat('d',64));
  perform public.record_play(p.id,repeat('d',64));
  select total_plays into n from public.project_stats where project_id=p.id;
  if n<>1 then raise exception 'duplicate play';end if;
  if public.delete_project(u2,p.id) then raise exception 'non-owner delete allowed';end if;
  if not public.delete_project(u1,p.id) then raise exception 'owner delete failed';end if;
  if not exists(select 1 from public.storage_deletions where storage_key=p.html_storage_key) then raise exception 'missing object deletion';end if;
end $$;
rollback;
