import test from 'node:test';
import assert from 'node:assert/strict';
import worker,{runMaintenance} from './worker.mjs';
import {digest} from './inference.mjs';
const a='12345678-1234-1234-1234-123456789abc', b='87654321-1234-1234-1234-123456789abc', c='99999999-1234-1234-1234-123456789abc', d='66666666-1234-1234-1234-123456789abc';
const key=id=>'attempts/'+id+'.html';
const env={SUPABASE_URL:'https://db.example',SUPABASE_PUBLISHABLE_KEY:'public',SUPABASE_SECRET_KEY:'secret',API_RATE_LIMITER:{limit:async()=>({success:true})},ALLOWED_ORIGINS:'https://game.example',CONTENT_ORIGIN:'https://content.example'};
const response=v=>new Response(JSON.stringify(v),{headers:{'Content-Type':'application/json'}});
test('maintenance is off by default and only acknowledges unreferenced deleted storage',async()=>{
  assert.deepEqual(await runMaintenance(env),{enabled:false});
  const original=globalThis.fetch, calls=[],deletes=[],acks=[],now=new Date('2026-12-29T12:00:00Z'),queued_at='2026-12-29T10:00:00Z';
  globalThis.fetch=async(url,options)=>{
    const u=new URL(url);
    calls.push(u.pathname);
    if(u.pathname==='/rest/v1/storage_deletions'){
      if(options.method==='DELETE'){acks.push(u.searchParams.get('storage_key'));return new Response(null,{status:204});}
      assert.equal(u.searchParams.get('queued_at'),'lte.2026-12-29T11:30:00.000Z');assert.equal(u.searchParams.get('limit'),'25');
      return response([a,b,c,d].map(id=>({storage_key:key(id),queued_at})));
    }
    if(u.pathname==='/rest/v1/attempts')return response(u.searchParams.get('id')==='eq.'+d?[{id:d}]:[]);
    if(u.pathname==='/rest/v1/projects')return response(u.searchParams.get('html_storage_key')==='eq.'+key(b)?[{id:b}]:[]);
    if(u.pathname.startsWith('/rest/v1/rpc/'))return response(null);
    throw Error(url);
  };
  try{
    const result=await runMaintenance({...env,MAINTENANCE_ENABLED:'true',HTML_BUCKET:{async delete(k){deletes.push(k);if(k===key(c))throw Error('retry later');}}},{now,reconcile:true});
    assert.deepEqual(result,{enabled:true,deleted:1,retained:2,failed:1});
    assert.deepEqual(acks,['eq.'+key(a)]);
    assert.deepEqual(deletes,[key(a),key(c)]);
    assert.ok(calls.includes('/rest/v1/rpc/maintenance'));assert.ok(calls.includes('/rest/v1/rpc/reconcile_likes'));
  }finally{globalThis.fetch=original;}
});
test('moderation endpoints deny players and require verified preview snapshot',async()=>{
  const original=globalThis.fetch,html='<html><body>Test</body></html>',bytes=new TextEncoder().encode(html),hash=await digest(html);
  let role='player',decision=null;
  globalThis.fetch=async(url,options)=>{
    const u=new URL(url);
    if(u.pathname==='/auth/v1/user')return response({id:a});
    if(u.pathname==='/rest/v1/account_controls')return response([{role,account_status:'active'}]);
    if(u.pathname==='/rest/v1/projects')return response([{id:b,title:'Test',description:'Review',html_storage_key:key(b),html_hash:hash,html_size_bytes:bytes.length}]);
    if(u.pathname==='/rest/v1/project_tags')return response([{tag:'game'}]);
    if(u.pathname==='/rest/v1/rpc/moderate_project_checked'){decision=JSON.parse(options.body);return response(true);}
    throw Error(url);
  };
  const request=(path,data)=>new Request('https://api.example'+path,{method:data?'POST':'GET',headers:{Authorization:'Bearer reviewer','CF-Connecting-IP':'192.0.2.1',Origin:'https://game.example',...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});
  const bound={...env,HTML_BUCKET:{get:async()=>({size:bytes.length,arrayBuffer:async()=>bytes.buffer})}};
  try{
    assert.equal((await worker.fetch(request('/moderation/queue'),bound)).status,403);
    role='moderator';
    const preview=await worker.fetch(request('/moderation/preview?projectId='+b),bound);assert.equal(preview.status,200);
    const {review}=await preview.json();assert.deepEqual(review,{projectId:b,title:'Test',description:'Review',htmlHash:hash,tags:['game']});
    assert.equal((await worker.fetch(request('/moderation/decision',{projectId:b,status:'approved'}),bound)).status,400);
    assert.equal((await worker.fetch(request('/moderation/decision',{projectId:b,status:'approved',review}),bound)).status,200);
    assert.deepEqual(decision,{p_moderator:a,p_project:b,p_status:'approved',p_snapshot:review});
  }finally{globalThis.fetch=original;}
});
