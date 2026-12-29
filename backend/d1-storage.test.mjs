import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {createD1HtmlStore} from './html-storage.mjs';
import worker,{runMaintenance} from './worker.mjs';
import bundled from './deploy/worker.mjs';
import {digest} from './inference.mjs';
const id='12345678-1234-1234-1234-123456789abc', key='attempts/'+id+'.html', slug='a'.repeat(32);
const bytes=new TextEncoder().encode('<html><body>Test</body></html>');
function fixture(){
  const sql=new DatabaseSync(':memory:');
  sql.exec(readFileSync(new URL('./d1/schema.sql',import.meta.url),'utf8'));
  let failure=false;
  const db={prepare(query){return {bind(...args){
    args=args.map(x=>x instanceof ArrayBuffer?new Uint8Array(x):x);
    return {async run(){if(failure)throw Error('D1 quota exceeded');return {success:true,meta:sql.prepare(query).run(...args)};},
      async first(){if(failure)throw Error('D1 unavailable');const row=sql.prepare(query).get(...args);return row?{...row,body:Array.from(row.body)}:null;}
    };
  }}}};
  return {db,sql,fail(v){failure=v}};
}
test('D1 SQL schema and adapter preserve exact bytes, immutable concurrent insert, integrity, retryable delete',async()=>{
  const {db,sql,fail}=fixture();try{
    const store=createD1HtmlStore(db),opts={onlyIf:{etagDoesNotMatch:'*'}};
    const other=new TextEncoder().encode('<html>other</html>');
    const results=await Promise.all([store.put(key,bytes,opts),store.put(key,other,opts)]);
    assert.equal(results.filter(Boolean).length,1);
    const obj=await store.get(key);assert.deepEqual(new Uint8Array(await obj.arrayBuffer()),bytes);
    assert.equal(await store.put(key,other,opts),null);
    await assert.rejects(store.put(key,bytes,{}),/immutable/);
    await assert.rejects(store.put('bad-key',bytes,opts),/Invalid/);
    await assert.rejects(store.put(key,new Uint8Array(32769),opts),/size/);
    sql.prepare('UPDATE html_objects SET sha256=? WHERE storage_key=?').run('f'.repeat(64),key);
    await assert.rejects(store.get(key),/integrity/);
    fail(true);await assert.rejects(store.delete(key),/quota/);
    fail(false);assert.equal(sql.prepare('SELECT count(*) n FROM html_objects').get().n,1);
    await store.delete(key);await store.delete(key);assert.equal(await store.get(key),null);
  }finally{sql.close();}
});
const env={WORKER_MODE:'content',API_ORIGIN:'https://api.example',CONTENT_ORIGIN:'https://content.example',ALLOWED_ORIGINS:'https://game.example',SUPABASE_URL:'https://db.example',SUPABASE_PUBLISHABLE_KEY:'public',SUPABASE_SECRET_KEY:'secret'};
test('bundled Worker rejects aliases and cross-role routes before network; verified D1 content keeps sandbox CSP',async()=>{
  const {db,sql}=fixture(),store=createD1HtmlStore(db);await store.put(key,bytes,{onlyIf:{etagDoesNotMatch:'*'}});
  const old=globalThis.fetch;let calls=0;
  globalThis.fetch=async url=>{calls++;assert.match(url,/\/rest\/v1\/projects\?/);return Response.json([{html_storage_key:key,html_size_bytes:bytes.length,html_hash:await digest(bytes)}]);};
  try{
    const content={...env,HTML_DB:db},api={...content,WORKER_MODE:'api'};
    assert.equal((await bundled.fetch(new Request('https://alias.example/health'),api)).status,403);
    assert.equal((await bundled.fetch(new Request('https://alias.example/html/'+slug),content)).status,403);
    assert.equal((await bundled.fetch(new Request('https://content.example/health'),content)).status,404);
    assert.equal((await bundled.fetch(new Request('https://api.example/html/'+slug),api)).status,404);
    assert.equal((await bundled.fetch(new Request('https://api.example/health'),{...api,WORKER_MODE:undefined})).status,503);
    assert.equal(calls,0);
    const r=await bundled.fetch(new Request('https://content.example/html/'+slug),content);
    assert.equal(r.status,200);assert.equal(await r.text(),new TextDecoder().decode(bytes));assert.match(r.headers.get('Content-Security-Policy'),/sandbox allow-scripts/);
  }finally{globalThis.fetch=old;sql.close();}
});
test('D1 cleanup retains queue when deletion fails and never falls back to R2',async()=>{
  const {db,sql,fail}=fixture(),store=createD1HtmlStore(db);await store.put(key,bytes,{onlyIf:{etagDoesNotMatch:'*'}});
  const old=globalThis.fetch;let ack=0;const queued_at='2026-12-29T10:00:00Z';
  globalThis.fetch=async(url,options)=>{
    if(url.includes('/rpc/'))return Response.json(null);
    if(url.includes('/storage_deletions?')){if(options.method==='DELETE'){ack++;return new Response(null,{status:204});}return Response.json([{storage_key:key,queued_at}]);}
    if(url.includes('/attempts?')||url.includes('/projects?'))return Response.json([]);
    throw Error(url);
  };
  const bound={...env,WORKER_MODE:'api',HTML_DB:db,HTML_BUCKET:{delete(){assert.fail('legacy R2 fallback');}},MAINTENANCE_ENABLED:'true'};
  try{
    fail(true);assert.equal((await runMaintenance(bound,{now:new Date('2026-12-29T12:00:00Z')})).failed,1);assert.equal(ack,0);
    fail(false);assert.equal((await runMaintenance(bound,{now:new Date('2026-12-29T12:00:00Z')})).deleted,1);assert.equal(ack,1);assert.equal(await store.get(key),null);
    assert.deepEqual(await runMaintenance({...bound,WORKER_MODE:'content'}),{enabled:false});
  }finally{globalThis.fetch=old;sql.close();}
});
