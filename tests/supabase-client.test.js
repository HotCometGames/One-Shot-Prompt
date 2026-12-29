import test from 'node:test';
import assert from 'node:assert/strict';
import {createGameSupabase} from '../src/supabase-client.js';
const url='https://test.supabase.co',publishableKey='sb_publishable_test';
test('uses only public key and reads a bounded row',async()=>{
  let requested;
  const app=createGameSupabase({url,publishableKey,browser:false,fetch:async(input,init)=>{
    requested=new URL(input);
    assert.equal(new Headers(init.headers).get('apikey'),publishableKey);
    return new Response(JSON.stringify([{id:'test-row'}]),{status:200,headers:{'Content-Type':'application/json'}});
  }});
  const result=await app.checkConnection();
  assert.equal(requested.pathname,'/rest/v1/challenges');
  assert.equal(requested.searchParams.get('limit'),'1');
  assert.equal(result.readable,true);
  assert.deepEqual(result.rows,[{id:'test-row'}]);
});
test('missing table is not reported as a successful read',async()=>{
  const app=createGameSupabase({url,publishableKey,browser:false,fetch:async()=>new Response(JSON.stringify({code:'PGRST205',message:'missing table'}),{status:404,headers:{'Content-Type':'application/json'}})});
  const result=await app.checkConnection();
  assert.equal(result.reachable,true);
  assert.equal(result.readable,false);
  assert.equal(result.code,'PGRST205');
});
test('rejects a secret key and non-HTTPS remote origin',()=>{
  assert.throws(()=>createGameSupabase({url,publishableKey:'sb_secret_fake'}),/publishable key/);
  assert.throws(()=>createGameSupabase({url:'http://test.supabase.co',publishableKey}),/HTTPS/);
});
