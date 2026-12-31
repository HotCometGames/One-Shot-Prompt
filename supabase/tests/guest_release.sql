begin;
do $$
declare u uuid:=gen_random_uuid(); u2 uuid:=gen_random_uuid(); cfg uuid; ch uuid; g public.guest_sessions; g2 public.guest_sessions; result jsonb; a uuid; p public.projects;
begin
 if has_table_privilege('authenticated','public.release_network_attempts','SELECT') or has_function_privilege('anon','public.reserve_release_groq_attempt(uuid,uuid,uuid,text,integer,integer,integer,integer,integer,integer,integer,text)','EXECUTE') then raise exception 'unsafe release grant';end if;
 insert into auth.users(id,aud,role,email) values(u,'authenticated','authenticated',u||'@example.invalid'),(u2,'authenticated','authenticated',u2||'@example.invalid');
 insert into public.model_configs(provider,model_name,model_revision,system_prompt_version,max_input_characters,max_output_tokens,max_html_bytes,max_generation_seconds) values('groq','openai/gpt-oss-120b','provider-managed','html-v1',600,2000,32768,30) returning id into cfg;
 insert into public.challenges(challenge_number,title,description,starts_at,ends_at,voting_ends_at,model_config_id,status) values(9999,'Public creative beta v1','test',now()-interval '1 minute',now()+interval '30 minutes',now()+interval '31 minutes',cfg,'scheduled') returning id into ch;
 g:=public.open_guest(repeat('a',64));g2:=public.open_guest(repeat('b',64));
 result:=public.reserve_release_groq_attempt(null,g.id,ch,repeat('c',64),50,10,1024,10,40000,4,6500,repeat('d',64));
 a:=(result->'attempt'->>'id')::uuid;
 begin perform public.reserve_release_groq_attempt(null,g2.id,ch,repeat('e',64),50,10,1024,10,40000,4,6500,repeat('d',64));raise exception 'network reset permitted' using errcode='ZX001';exception when unique_violation then null;end;
 if (select count(*) from public.groq_inference_reservations)<>1 then raise exception 'network denial consumed quota';end if;
 perform public.finish_groq_usage(a,'success',100,100,200);
 perform public.finish_generation(a,true,3,repeat('f',64),'attempts/'||a||'.html',100);
 perform public.save_draft(null,g.id,ch,'Maze Game','Reach the star',array['puzzle']);
 result:=public.claim_guest(u,g.id,ch);if result->>'status'<>'claimed' then raise exception 'claim failed';end if;
 begin perform public.claim_guest(u2,g.id,ch);raise exception 'cross claim allowed' using errcode='ZX001';exception when raise_exception then null;end;
 p:=public.save_project(u,ch);if p.visibility<>'private' or p.moderation_status<>'pending' then raise exception 'public before moderation';end if;
 begin perform public.publish_project(u,p.id);raise exception 'unreviewed publish allowed' using errcode='ZX001';exception when raise_exception then null;end;
 update public.account_controls set role='moderator' where user_id=u2;
 perform public.moderate_project(u2,p.id,'approved');p:=public.publish_project(u,p.id);
 if p.visibility<>'public' then raise exception 'moderated publish failed';end if;
 perform public.request_release_removal(u);perform public.request_release_removal(u);if (select count(*) from public.release_removal_requests where user_id=u)<>1 then raise exception 'removal request not idempotent';end if;
 if has_table_privilege('authenticated','public.release_removal_requests','INSERT') or has_function_privilege('anon','public.request_release_removal(uuid)','EXECUTE') then raise exception 'unsafe removal grant';end if;
 perform public.set_vote(u2,p.id,true);perform public.set_vote(u2,p.id,true);
 if (select total_likes from public.project_stats where project_id=p.id)<>1 then raise exception 'duplicate real vote';end if;
end $$;
rollback;
