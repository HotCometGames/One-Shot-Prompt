-- Disposable local/staging fixture only. All rows roll back.
begin;
do $$
declare owner_id uuid:=gen_random_uuid(); reviewer_id uuid:=gen_random_uuid(); ch uuid; cfg uuid;
  g public.guest_sessions; a public.attempts; b public.attempts; p public.projects; snapshot jsonb; n bigint;
begin
  if has_function_privilege('authenticated','public.reserve_attempt_with_quota(uuid,uuid,uuid,text,integer,integer)','EXECUTE')
    or has_function_privilege('anon','public.moderate_project_checked(uuid,uuid,text,jsonb)','EXECUTE') then raise exception 'unsafe staging grants'; end if;
  insert into auth.users(id,aud,role,email) values(owner_id,'authenticated','authenticated',owner_id||'@example.invalid'),(reviewer_id,'authenticated','authenticated',reviewer_id||'@example.invalid');
  update public.account_controls set role='moderator' where user_id=reviewer_id;
  insert into public.model_configs(model_name,model_revision,system_prompt_version,max_input_characters,max_output_tokens,max_html_bytes,max_generation_seconds)
    values('test','test','test',1500,1200,32768,60) returning id into cfg;
  insert into public.challenges(challenge_number,title,description,starts_at,ends_at,voting_ends_at,model_config_id,status)
    values(999998,'Test challenge','Test only',now()-interval '2 hours',now()+interval '1 hour',now()+interval '2 hours',cfg,'scheduled') returning id into ch;
  g:=public.open_guest(repeat('a',64));
  a:=public.reserve_attempt_with_quota(null,g.id,ch,repeat('b',64),2,2);
  a:=public.start_generation(a.id);
  a:=public.finish_generation(a.id,false,2);
  if not exists(select 1 from public.storage_deletions where storage_key='attempts/'||a.id::text||'.html') then raise exception 'failed object was not queued';end if;
  b:=public.reserve_attempt_with_quota(owner_id,null,ch,repeat('d',64),2,2);
  begin
    perform public.reserve_attempt_with_quota(reviewer_id,null,ch,repeat('e',64),2,2);
    raise exception 'global quota not enforced' using errcode='ZX001';
  exception when sqlstate 'PT429' then null;end;
  select generation_attempts into n from public.daily_usage where date=(now() at time zone 'UTC')::date;
  if n<>2 or exists(select 1 from public.attempts where user_id=reviewer_id) then raise exception 'quota consumed rejected attempt';end if;
  b:=public.start_generation(b.id);
  b:=public.finish_generation(b.id,true,2,repeat('f',64),'attempts/'||b.id::text||'.html',100);
  b:=public.save_draft(owner_id,null,ch,'Old title','Description',array['Game']);
  p:=public.save_project(owner_id,ch);
  snapshot:=jsonb_build_object('projectId',p.id,'title',p.title,'description',p.description,'htmlHash',p.html_hash,'tags',jsonb_build_array('game'));
  begin
    perform public.moderate_project_checked(owner_id,p.id,'approved',snapshot);
    raise exception 'non-moderator approved' using errcode='ZX001';
  exception when insufficient_privilege then null;end;
  b:=public.save_draft(owner_id,null,ch,'New title','Description',array['Game']);
  p:=public.save_project(owner_id,ch);
  begin
    perform public.moderate_project_checked(reviewer_id,p.id,'approved',snapshot);
    raise exception 'stale review approved' using errcode='ZX001';
  exception when sqlstate 'PT409' then null;end;
  snapshot:=jsonb_set(snapshot,'{title}',to_jsonb(p.title));
  if not public.moderate_project_checked(reviewer_id,p.id,'approved',snapshot) then raise exception 'valid review failed';end if;
  if not exists(select 1 from public.projects where id=p.id and visibility='private' and moderation_status='approved') then raise exception 'approval automatically published project';end if;
  p:=public.publish_project(owner_id,p.id);
  if p.visibility<>'public' then raise exception 'owner publication failed';end if;
  if not public.delete_project(owner_id,p.id) then raise exception 'cleanup test delete failed';end if;
  if not exists(select 1 from public.storage_deletions where storage_key=p.html_storage_key) then raise exception 'deleted project not queued';end if;
end $$;
rollback;
