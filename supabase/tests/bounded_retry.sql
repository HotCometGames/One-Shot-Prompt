begin;
do $$
declare cfg uuid; ch uuid; g public.guest_sessions; g2 public.guest_sessions; res jsonb; a uuid; dispatch uuid; rejected boolean;
begin
 if has_function_privilege('anon','public.reserve_release_groq_retry(uuid,uuid,uuid,text,integer,integer,integer,integer,integer,integer,integer,text)','EXECUTE') then raise exception 'unsafe retry grant';end if;
 insert into public.model_configs(provider,model_name,model_revision,system_prompt_version,max_input_characters,max_output_tokens,max_html_bytes,max_generation_seconds) values('groq','openai/gpt-oss-120b','provider-managed','html-v2',600,2000,32768,30) returning id into cfg;
 insert into public.challenges(challenge_number,release_day,title,description,starts_at,ends_at,voting_ends_at,model_config_id,status) values(9998,9998,'Retry Test','test',now()-interval '1 minute',now()+interval '30 minutes',now()+interval '31 minutes',cfg,'scheduled') returning id into ch;
 g:=public.open_guest(repeat('a',64));g2:=public.open_guest(repeat('b',64));
 res:=public.reserve_release_groq_attempt(null,g.id,ch,repeat('c',64),50,10,1024,10,40000,4,6500,repeat('d',64));a:=(res->'attempt'->>'id')::uuid;
 perform public.finish_groq_usage(a,'failed');perform public.finish_release_dispatch(a,a,false,0,'provider_rate_limited');
 if not coalesce((public.get_attempt(null,g.id,ch)->>'retryable')::boolean,false) then raise exception '429 retry not available';end if;
 begin perform public.reserve_release_groq_retry(null,g2.id,ch,repeat('c',64),50,10,1024,10,40000,4,6500,repeat('d',64));raise exception 'other identity retried' using errcode='ZX001';exception when raise_exception then null;end;
 begin perform public.reserve_release_groq_retry(null,g.id,ch,repeat('e',64),50,10,1024,10,40000,4,6500,repeat('d',64));raise exception 'different prompt retried' using errcode='ZX001';exception when raise_exception then null;end;
 begin perform public.reserve_release_groq_retry(null,g.id,ch,repeat('c',64),50,10,1024,10,40000,4,6500,repeat('f',64));raise exception 'different network retried' using errcode='ZX001';exception when raise_exception then null;end;
 begin perform public.reserve_release_groq_retry(null,g.id,ch,repeat('c',64),50,10,1024,10,40000,4,4000,repeat('d',64));raise exception 'retry token cap bypass' using errcode='ZX001';exception when sqlstate 'PT429' then null;end;
 if (select count(*) from public.groq_inference_reservations)<>1 then raise exception 'denied retry spent budget';end if;
 res:=public.reserve_release_groq_retry(null,g.id,ch,repeat('c',64),50,10,1024,10,40000,4,6500,repeat('d',64));dispatch:=(res->>'dispatch_id')::uuid;
 if dispatch=a or (res->'attempt'->>'id')::uuid<>a or (select count(*) from public.attempts where challenge_id=ch)<>1 then raise exception 'retry is not one shot/two dispatches';end if;
 if (select count(*) from public.groq_inference_reservations)<>2 then raise exception 'retry omitted ledger';end if;
 begin perform public.finish_release_dispatch(a,a,false,0,'provider_rate_limited');raise exception 'stale first dispatch finished retry' using errcode='ZX001';exception when raise_exception then null;end;
 perform public.finish_groq_usage(dispatch,'success',100,100,200);perform public.finish_release_dispatch(a,dispatch,true,3,null,repeat('f',64),'attempts/'||a||'.html',100);
 if (select status from public.attempts where id=a)<>'completed' or (select first_failure_reason from public.attempts where id=a)<>'provider_rate_limited' then raise exception 'retry lost first failure audit';end if;
 begin perform public.reserve_release_groq_retry(null,g.id,ch,repeat('c',64),50,10,1024,10,40000,4,6500,repeat('d',64));raise exception 'successful shot retried' using errcode='ZX001';exception when raise_exception then null;end;
end $$;
rollback;

begin;
do $$
declare cfg uuid; ch uuid; g public.guest_sessions; g2 public.guest_sessions; res jsonb; a uuid; dispatch uuid; rejected boolean;
begin
 if has_function_privilege('anon','public.reserve_release_groq_retry(uuid,uuid,uuid,text,integer,integer,integer,integer,integer,integer,integer,text)','EXECUTE') then raise exception 'unsafe retry grant';end if;
 insert into public.model_configs(provider,model_name,model_revision,system_prompt_version,max_input_characters,max_output_tokens,max_html_bytes,max_generation_seconds) values('groq','openai/gpt-oss-120b','provider-managed','html-v2',600,2000,32768,30) returning id into cfg;
 insert into public.challenges(challenge_number,release_day,title,description,starts_at,ends_at,voting_ends_at,model_config_id,status) values(9998,9998,'Retry Test','test',now()-interval '1 minute',now()+interval '30 minutes',now()+interval '31 minutes',cfg,'scheduled') returning id into ch;
 g:=public.open_guest(repeat('a',64));g2:=public.open_guest(repeat('b',64));
 res:=public.reserve_release_groq_attempt(null,g.id,ch,repeat('c',64),50,10,1024,10,40000,4,6500,repeat('d',64));a:=(res->'attempt'->>'id')::uuid;
 perform public.finish_groq_usage(a,'success',100,100,200);perform public.finish_release_dispatch(a,a,false,0,'format_invalid');
 if not coalesce((public.get_attempt(null,g.id,ch)->>'retryable')::boolean,false) then raise exception 'format retry not available';end if;
 begin perform public.reserve_release_groq_retry(null,g2.id,ch,repeat('c',64),50,10,1024,10,40000,4,6500,repeat('d',64));raise exception 'other identity retried' using errcode='ZX001';exception when raise_exception then null;end;
 begin perform public.reserve_release_groq_retry(null,g.id,ch,repeat('e',64),50,10,1024,10,40000,4,6500,repeat('d',64));raise exception 'different prompt retried' using errcode='ZX001';exception when raise_exception then null;end;
 begin perform public.reserve_release_groq_retry(null,g.id,ch,repeat('c',64),50,10,1024,10,40000,4,6500,repeat('f',64));raise exception 'different network retried' using errcode='ZX001';exception when raise_exception then null;end;
 begin perform public.reserve_release_groq_retry(null,g.id,ch,repeat('c',64),50,10,1024,10,40000,4,4000,repeat('d',64));raise exception 'retry token cap bypass' using errcode='ZX001';exception when sqlstate 'PT429' then null;end;
 if (select count(*) from public.groq_inference_reservations)<>1 then raise exception 'denied retry spent budget';end if;
 res:=public.reserve_release_groq_retry(null,g.id,ch,repeat('c',64),50,10,1024,10,40000,4,6500,repeat('d',64));dispatch:=(res->>'dispatch_id')::uuid;
 if dispatch=a or (res->'attempt'->>'id')::uuid<>a or (select count(*) from public.attempts where challenge_id=ch)<>1 then raise exception 'retry is not one shot/two dispatches';end if;
 if (select count(*) from public.groq_inference_reservations)<>2 then raise exception 'retry omitted ledger';end if;
 begin perform public.finish_release_dispatch(a,a,false,0,'format_invalid');raise exception 'stale first dispatch finished retry' using errcode='ZX001';exception when raise_exception then null;end;
 perform public.finish_groq_usage(dispatch,'success',100,100,200);perform public.finish_release_dispatch(a,dispatch,true,3,null,repeat('f',64),'attempts/'||a||'.html',100);
 if (select status from public.attempts where id=a)<>'completed' or (select first_failure_reason from public.attempts where id=a)<>'format_invalid' then raise exception 'retry lost first failure audit';end if;
 begin perform public.reserve_release_groq_retry(null,g.id,ch,repeat('c',64),50,10,1024,10,40000,4,6500,repeat('d',64));raise exception 'successful shot retried' using errcode='ZX001';exception when raise_exception then null;end;
end $$;
rollback;
