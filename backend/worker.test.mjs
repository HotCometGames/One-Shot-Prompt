import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import worker from './worker.mjs';
if(!globalThis.crypto)globalThis.crypto=webcrypto;
const env={ALLOWED_ORIGINS:'https://game.example',SUPABASE_URL:'https://db.example',SUPABASE_SERVICE_ROLE_KEY:'server-secret',SUPABASE_ANON_KEY:'public-key',GUEST_SIGNING_SECRET:'x'.repeat(48),API_RATE_LIMITER:{limit:async()=>({success:true})}};
const id='12345678-1234-1234-1234-123456789abc',other='87654321-1234-1234-1234-123456789abc';
const req=(path,method='GET',data,headers={})=>new Request('https://api.example'+path,{method,headers:{Origin:'https://game.example','CF-Connecting-IP':'192.0.2.1',...(data===undefined?{}:{'Content-Type':'application/json'}),...headers},...(data===undefined?{}:{body:JSON.stringify(data)})});
const response=v=>new Response(JSON.stringify(v),{headers:{'Content-Type':'application/json'}});
test('health is truthful without backend credentials',async()=>{
  const r=await worker.fetch(req('/health'),{ALLOWED_ORIGINS:env.ALLOWED_ORIGINS});
  assert.equal(r.status,200);assert.deepEqual(await r.json(),{ok:true,mode:'foundation',generationEnabled:false});
});
test('untrusted browser origin is denied',async()=>{
  const r=await worker.fetch(req('/health','GET',undefined,{Origin:'https://evil.example'}),env);assert.equal(r.status,403);
});
test('credential-free voting is denied without touching database',async()=>{
  const r=await worker.fetch(req('/vote','POST',{projectId:id,liked:true}),env);assert.equal(r.status,401);
});
test('real generation is disabled and does not reserve an attempt',async()=>{
  const r=await worker.fetch(req('/generate','POST',{challengeId:id,prompt:'test'}),env);assert.equal(r.status,503);
});
test('write requires configured rate limiter',async()=>{
  const r=await worker.fetch(req('/guest','POST',{}),{...env,API_RATE_LIMITER:null});assert.equal(r.status,503);
});
test('authenticated vote uses verified identity, not request userId',async()=>{
  const original=globalThis.fetch;
  let rpc;
  globalThis.fetch=async(url,options)=>{
    if(url.endsWith('/auth/v1/user')){assert.equal(options.headers.Authorization,'Bearer user-token');assert.equal(options.headers.apikey,'public-key');return response({id});}
    if(url.endsWith('/rpc/set_vote')){rpc=JSON.parse(options.body);assert.equal(options.headers.Authorization,'Bearer server-secret');return response({liked:true,likes:1});}
    throw Error('Unexpected call '+url);
  };
  try {
    const r=await worker.fetch(req('/vote','POST',{projectId:other,liked:true,userId:other},{Authorization:'Bearer user-token'}),env);
    assert.equal(r.status,200);assert.deepEqual(rpc,{p_user:id,p_project:other,p_liked:true});assert.deepEqual(await r.json(),{liked:true,likes:1});
  } finally {globalThis.fetch=original;}
});
test('signed guest token resolves via hash and rejects tampering',async()=>{
  const original=globalThis.fetch;
  let hash;
  globalThis.fetch=async(url,options)=>{
    if(url.endsWith('/rpc/open_guest')){hash=JSON.parse(options.body).p_token_hash;return response({id});}
    if(url.includes('/guest_sessions?')){assert.ok(url.includes(hash));return response([{id,expires_at:new Date(Date.now()+60000).toISOString(),claimed_by:null}]);}
    if(url.includes('/challenges?'))return response([{model_configs:{provider:'huggingface'}}]);
    if(url.endsWith('/rpc/get_attempt')){assert.deepEqual(JSON.parse(options.body),{p_user:null,p_guest:id,p_challenge:other});return response(null);}
    throw Error('Unexpected call '+url);
  };
  try{
    const r=await worker.fetch(req('/guest','POST',{}),env);assert.equal(r.status,201);
    const {token}=await r.json();assert.equal(hash.length,64);assert.ok(!hash.includes(token));
    const valid=await worker.fetch(req('/attempt?challengeId='+other,'GET',undefined,{'X-Guest-Token':token}),env);
    assert.equal(valid.status,200);
    const invalid=await worker.fetch(req('/attempt?challengeId='+other,'GET',undefined,{'X-Guest-Token':(token[0]==='A'?'B':'A')+token.slice(1)}),env);
    assert.equal(invalid.status,401);
  } finally {globalThis.fetch=original;}
});

test('modern secret key uses apikey header, user JWT is verified with publishable key',async()=>{
  const modern={...env,SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',SUPABASE_SECRET_KEY:'sb_secret_test'};
  const original=globalThis.fetch;
  try {
    globalThis.fetch=async(url,options)=>{
      if(url.endsWith('/auth/v1/user')){
        assert.equal(options.headers.apikey,'sb_publishable_test');
        assert.equal(options.headers.Authorization,'Bearer user-token');
        return response({id});
      }
      if(url.endsWith('/rpc/set_vote')){
        assert.equal(options.headers.apikey,'sb_secret_test');
        assert.equal(options.headers.Authorization,undefined);
        return response({liked:true,likes:1});
      }
      throw Error('Unexpected call '+url);
    };
    const r=await worker.fetch(req('/vote','POST',{projectId:other,liked:true},{Authorization:'Bearer user-token'}),modern);
    assert.equal(r.status,200);
  } finally {globalThis.fetch=original;}
});
test('username writes authenticate owner, reject fields and invalid names, and report collision',async()=>{
  const original=globalThis.fetch;let calls=0;
  try {
    globalThis.fetch=async(url,options)=>{
      if(url.endsWith('/auth/v1/user'))return response({id});
      if(url.endsWith('/rpc/update_profile')){
        calls++;const data=JSON.parse(options.body);
        assert.equal(data.p_user,id);assert.equal(options.headers.Authorization,'Bearer server-secret');
        if(data.p_username==='taken')return new Response(JSON.stringify({code:'23505',message:'private diagnostic'}),{status:409});
        assert.equal(data.p_username,'cool_player');return response({id,username:data.p_username,avatar_url:'private'});
      }
      throw Error(url);
    };
    const auth={Authorization:'Bearer user-token'};
    assert.equal((await worker.fetch(req('/profile/username','POST',{username:'valid'}),env)).status,401);
    for(const data of [{username:'a'},{username:'ADMIN_1'},{username:'valid',userId:other},{username:'valid',role:'admin'},{username:'a'.repeat(21)}]){
      assert.equal((await worker.fetch(req('/profile/username','POST',data,auth),env)).status,400);
    }
    assert.equal(calls,0);
    const good=await worker.fetch(req('/profile/username','POST',{username:' Cool_Player '},auth),env);
    assert.equal(good.status,200);assert.deepEqual(await good.json(),{id,username:'cool_player'});
    const collision=await worker.fetch(req('/profile/username','POST',{username:'TAKEN'},auth),env);
    assert.equal(collision.status,409);assert.deepEqual(await collision.json(),{error:'That username is already taken.'});
  }finally {globalThis.fetch=original;}
});
test('friends starter public metadata, real verified vote identity, and reports are scoped',async()=>{
 const original=globalThis.fetch;let votes=0,reports=0;
 globalThis.fetch=async(url,options)=>{
   const data=options.body?JSON.parse(options.body):null;
   if(url.endsWith('/auth/v1/user'))return response({id});
   if(url.endsWith('/rpc/beta_starter_cards')){assert.equal(data.p_user,null);return response([{id:'starter-memory',title:'Memory Garden',description:'Match pairs',likes:0,liked:false}]);}
   if(url.endsWith('/rpc/beta_starter_vote')){votes++;assert.deepEqual(data,{p_user:id,p_starter:'starter-memory',p_liked:true});return response({liked:true,likes:1});}
   if(url.endsWith('/rpc/beta_starter_report')){reports++;assert.deepEqual(data,{p_user:id,p_starter:'starter-memory',p_reason:'broken'});return response({reported:true});}
   throw Error(url);
 };
 try{
   const publicCards=await worker.fetch(req('/beta/starters'),env);assert.equal(publicCards.status,200);assert.equal((await publicCards.json())[0].likes,0);
   assert.equal((await worker.fetch(req('/beta/vote','POST',{id:'starter-memory',liked:true}),env)).status,401);
   const auth={Authorization:'Bearer user-token'};
   assert.equal((await worker.fetch(req('/beta/vote','POST',{id:'starter-memory',liked:true,userId:other},auth),env)).status,400);
   assert.equal((await worker.fetch(req('/beta/vote','POST',{id:'starter-memory',liked:true},auth),env)).status,200);
   assert.equal((await worker.fetch(req('/beta/report','POST',{id:'starter-memory',reason:'broken'},auth),env)).status,200);
   assert.equal(votes,1);assert.equal(reports,1);
 }finally{globalThis.fetch=original;}
});
