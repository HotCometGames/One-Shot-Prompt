import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.mjs';
import {issueTicket,readTicket,digest,verifyHtml} from './inference.mjs';
const secret='g'.repeat(48),callbackSecret='c'.repeat(48);
const id='12345678-1234-1234-1234-123456789abc',user='87654321-1234-1234-1234-123456789abc',cid='99999999-1234-1234-1234-123456789abc';
test('signed generation tickets are bound to the prompt and resistant to tampering',async()=>{
  const hash=await digest('prompt'),ticket=await issueTicket(id,hash,secret);
  assert.equal((await readTicket(ticket,secret)).attemptId,id);
  assert.equal((await readTicket(ticket,secret)).promptHash,hash);
  await assert.rejects(readTicket((ticket[0]==='A'?'B':'A')+ticket.slice(1),secret));
  assert.throws(()=>verifyHtml('not html',1000));
  assert.throws(()=>verifyHtml('<html>oversize</html>',5));
});
test('one-shot reservation, provider authentication, one start, verified immutable storage, and preview',async()=>{
  const prompt='Make a tiny game',html='<html><body>test</body></html>';
  let attempt=null,stored=null,starts=0;
  const env={GENERATION_ENABLED:'true',DAILY_GENERATION_LIMIT:'10',HF_SPACE_ORIGIN:'https://game.hf.space',HF_MODEL_NAME:'test',HF_MODEL_REVISION:'a'.repeat(40),ALLOWED_ORIGINS:'https://game.example',CONTENT_ORIGIN:'https://content.example',SUPABASE_URL:'https://db.example',SUPABASE_PUBLISHABLE_KEY:'public',SUPABASE_SECRET_KEY:'secret',GUEST_SIGNING_SECRET:secret,INFERENCE_CALLBACK_SECRET:callbackSecret,API_RATE_LIMITER:{limit:async()=>({success:true})},HTML_BUCKET:{
    async put(key,bytes,options){assert.equal(options.onlyIf.etagDoesNotMatch,'*');if(stored)return null;stored={key,bytes};return {};},
    async get(key){if(stored?.key!==key)return null;return {size:stored.bytes.length,arrayBuffer:async()=>stored.bytes.buffer};}
  }};
  const response=value=>new Response(JSON.stringify(value),{headers:{'Content-Type':'application/json'}});
  const original=globalThis.fetch;
  const r=(path,method='GET',data,provider=false,host='https://api.example')=>new Request(host+path,{method,headers:{...(provider?{}:{Origin:'https://game.example','CF-Connecting-IP':'192.0.2.1'}),Authorization:'Bearer '+(provider?callbackSecret:'user-token'),...(data===undefined?{}:{'Content-Type':'application/json'})},...(data===undefined?{}:{body:JSON.stringify(data)})});
  globalThis.fetch=async(url,options)=>{
    const u=new URL(url),data=options.body?JSON.parse(options.body):null;
    switch(u.pathname){
      case '/auth/v1/user':return response({id:user});
      case '/rest/v1/rpc/current_challenge':return response([{id:cid,prompt_limit:1500}]);
      case '/rest/v1/rpc/reserve_attempt_with_quota':assert.equal(data.p_daily_cap,10);attempt={id,challenge_id:cid,user_id:user,status:'reserved',prompt_hash:data.p_prompt_hash};return response(attempt);
      case '/rest/v1/attempts':return response([attempt]);
      case '/rest/v1/challenges':return response([{title:'Test',description:'Build',model_configs:{max_generation_seconds:80,max_html_bytes:32768,provider:'huggingface',model_name:'test',model_revision:'a'.repeat(40),system_prompt_version:'html-v1',max_output_tokens:1200}}]);
      case '/rest/v1/rpc/start_generation':
        if(attempt.status!=='reserved')return new Response(JSON.stringify({code:'P0001'}),{status:400});
        starts++;attempt.status='generating';return response(attempt);
      case '/rest/v1/rpc/finish_generation':
        assert.equal(data.p_hash,await digest(html));attempt={...attempt,status:'completed',result_hash:data.p_hash,result_size_bytes:data.p_bytes,result_storage_key:data.p_key};return response(attempt);
      case '/rest/v1/projects':return response([{html_storage_key:attempt.result_storage_key,html_hash:attempt.result_hash,html_size_bytes:attempt.result_size_bytes}]);
      default:throw Error(url);
    }
  };
  try{
    const reserved=await worker.fetch(r('/generate','POST',{challengeId:cid,prompt}),env);assert.equal(reserved.status,201);
    const {ticket}=await reserved.json();
    assert.equal((await worker.fetch(r('/inference/start','POST',{ticket,prompt}),env)).status,403);
    assert.equal((await worker.fetch(r('/inference/start','POST',{ticket,prompt:'modified'},true),env)).status,400);
    assert.equal((await worker.fetch(r('/inference/start','POST',{ticket,prompt},true),env)).status,200);
    assert.equal((await worker.fetch(r('/inference/start','POST',{ticket,prompt},true),env)).status,409);assert.equal(starts,1);
    const completed=await worker.fetch(r('/inference/finish','POST',{ticket,success:true,duration:1,html},true),env);
    assert.equal(completed.status,200);assert.equal((await completed.json()).status,'completed');
    const privatePreview=await worker.fetch(r('/attempt/preview?challengeId='+cid),env);assert.deepEqual(await privatePreview.json(),{html});
    const content=await worker.fetch(new Request('https://content.example/html/'+'a'.repeat(32)),env);
    assert.equal(await content.text(),html);assert.match(content.headers.get('Content-Security-Policy'),/sandbox allow-scripts/);
    assert.equal((await worker.fetch(new Request('https://api.example/html/'+'a'.repeat(32)),env)).status,404);
  }finally{globalThis.fetch=original;}
});
