-- Disposable embedded/local fixture. No hosted data or external model calls.
begin;
do $$
declare u1 uuid:=gen_random_uuid();u2 uuid:=gen_random_uuid();u3 uuid:=gen_random_uuid();u4 uuid:=gen_random_uuid();
 cfg uuid; ch uuid; result jsonb; a1 uuid; a2 uuid; a3 uuid; other uuid:=gen_random_uuid(); stale uuid:=gen_random_uuid(); n bigint;
begin
  if has_function_privilege('authenticated','public.reserve_groq_attempt(uuid,uuid,uuid,text,integer,integer,integer,integer,integer,integer,integer)','EXECUTE')
    or has_function_privilege('anon','public.finish_groq_usage(uuid,text,integer,integer,integer)','EXECUTE')
    or has_table_privilege('authenticated','public.groq_inference_reservations','SELECT') then
    raise exception 'unsafe Groq budget grants';end if;
  insert into auth.users(id,aud,role,email) values(u1,'authenticated','authenticated',u1||'@example.invalid'),(u2,'authenticated','authenticated',u2||'@example.invalid'),(u3,'authenticated','authenticated',u3||'@example.invalid'),(u4,'authenticated','authenticated',u4||'@example.invalid');
  insert into public.model_configs(model_name,model_revision,system_prompt_version,max_input_characters,max_output_tokens,max_html_bytes,max_generation_seconds,provider)
    values('openai/gpt-oss-120b','provider-managed','html-v1',1500,2000,32768,30,'groq') returning id into cfg;
  insert into public.challenges(challenge_number,title,description,starts_at,ends_at,voting_ends_at,model_config_id,status)
    values(999997,'Groq fixture','Test only',now()-interval '1 hour',now()+interval '1 hour',now()+interval '2 hours',cfg,'scheduled') returning id into ch;
  begin
    update public.model_configs set model_name='openai/gpt-oss-20b' where id=cfg;
    raise exception 'Released model was switched' using errcode='ZX001';
  exception when raise_exception then null;end;
  -- Atomic reservation marks the attempt generating, so a duplicate request cannot dispatch.
  result:=public.reserve_groq_attempt(u1,null,ch,repeat('a',64),2,40,1024,40,160000,6,7000);a1:=(result->'attempt'->>'id')::uuid;
  if result->'attempt'->>'status'<>'generating' then raise exception 'provider attempt not started';end if;
  begin
    perform public.reserve_groq_attempt(u1,null,ch,repeat('a',64),2,40,1024,40,160000,6,7000);
    raise exception 'duplicate shot dispatched' using errcode='ZX001';
  exception when unique_violation then null;end;
  result:=public.reserve_groq_attempt(u2,null,ch,repeat('b',64),2,40,1024,40,160000,6,7000);a2:=(result->'attempt'->>'id')::uuid;
  perform public.finish_groq_usage(a1,'success',100,200,300);
  perform public.finish_groq_usage(a2,'failed');
  perform public.finish_generation(a1,false,2);
  perform public.finish_generation(a2,false,2);
  begin
    perform public.reserve_groq_attempt(u3,null,ch,repeat('c',64),2,40,1024,40,160000,6,7000);
    raise exception 'rolling token cap not enforced' using errcode='ZX001';
  exception when sqlstate 'PT429' then null;end;
  if exists(select 1 from public.attempts where user_id=u3) then raise exception 'quota failure consumed a shot';end if;
  -- Model 20B's previous usage still counts for the current 120B challenge.
  update public.groq_inference_reservations set reserved_at=clock_timestamp()-interval '3 minutes' where attempt_id in (a1,a2);
  insert into public.groq_inference_reservations(attempt_id,model_name,reserved_at,prompt_bound,completion_bound,state,settled_at)
    values(other,'openai/gpt-oss-20b',clock_timestamp()-interval '4 minutes',1024,1000,'success',now());
  begin
    perform public.reserve_groq_attempt(u3,null,ch,repeat('c',64),2,40,1024,40,10000,6,7000);
    raise exception 'cross-model daily token cap not enforced' using errcode='ZX001';
  exception when sqlstate 'PT429' then null;end;
  begin
    perform public.reserve_groq_attempt(u3,null,ch,repeat('c',64),2,40,1024,3,160000,6,7000);
    raise exception 'account-wide request cap not enforced' using errcode='ZX001';
  exception when sqlstate 'PT429' then null;end;
  -- A crashed Worker leaves a stale pending reservation and pauses future dispatch.
  insert into public.groq_inference_reservations(attempt_id,model_name,reserved_at,prompt_bound,completion_bound)
    values(stale,'openai/gpt-oss-20b',clock_timestamp()-interval '4 minutes',1024,1000);
  begin
    perform public.reserve_groq_attempt(u3,null,ch,repeat('c',64),2,40,1024,40,160000,6,7000);
    raise exception 'stale reservation did not pause service' using errcode='ZX001';
  exception when sqlstate 'PT503' then null;end;
  delete from public.groq_inference_reservations where attempt_id=stale;
  -- Deleting an attempt cannot refund its provider allocation.
  delete from public.attempts where id=a2;
  if not exists(select 1 from public.groq_inference_reservations where attempt_id=a2 and reserved_tokens=3024) then
    raise exception 'attempt deletion refunded usage';end if;
  result:=public.reserve_groq_attempt(u3,null,ch,repeat('c',64),2,40,1024,40,160000,6,7000);a3:=(result->'attempt'->>'id')::uuid;
  result:=public.finish_groq_usage(a3,'success',2000,100,2100);
  if result->>'state'<>'anomaly' then raise exception 'provider usage overage not detected';end if;
  begin
    perform public.reserve_groq_attempt(u4,null,ch,repeat('d',64),2,40,1024,40,160000,6,7000);
    raise exception 'anomaly did not pause service' using errcode='ZX001';
  exception when sqlstate 'PT503' then null;end;
  select count(*) into n from public.groq_inference_reservations;
  if n<>4 then raise exception 'unexpected Groq budget record count';end if;
end $$;
rollback;
