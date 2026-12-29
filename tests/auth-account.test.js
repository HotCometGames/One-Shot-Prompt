import test from 'node:test';
import assert from 'node:assert/strict';
import {readVerifiedAccount,observeVerifiedAccount,safeReturnHash} from '../src/auth-account.js';
function mock({session=true,fail=false,profile=true}={}){
  let getUserCalls=0, callback, unsubscribed=false;
  const client={
    auth:{
      async getSession(){return {data:{session:session?{access_token:'not-for-ui'}:null}}},
      async getUser(){getUserCalls++;return fail?{error:new Error('invalid session')}:{data:{user:{id:'real-id',email:'private@example.test',user_metadata:{name:'Private Name'}}}}},
      onAuthStateChange(fn){callback=fn;return {data:{subscription:{unsubscribe(){unsubscribed=true}}}}}
    },
    from(table){assert.equal(table,'profiles');return {
      select(columns){assert.equal(columns,'id,username');return this},
      eq(column,value){assert.equal(column,'id');assert.equal(value,'real-id');return this},
      async maybeSingle(){return profile?{data:{id:'real-id',username:'player_real'}}:{error:new Error('profile unavailable')}}
    }}
  };
  return {client,emit:(...args)=>callback(...args),get calls(){return getUserCalls},get unsubscribed(){return unsubscribed}};
}
test('anonymous player stays a guest without requesting user information',async()=>{
  const m=mock({session:false});assert.equal(await readVerifiedAccount(m.client),null);assert.equal(m.calls,0);
});
test('account is server-verified and excludes email, tokens and Google metadata',async()=>{
  const m=mock();assert.deepEqual(await readVerifiedAccount(m.client),{id:'real-id',username:'player_real'});assert.equal(m.calls,1);
});
test('invalid stored auth session cannot become a verified account',async()=>{
  await assert.rejects(readVerifiedAccount(mock({fail:true}).client),/invalid session/);
});
test('missing profile is not a fake demo account',async()=>{
  assert.deepEqual(await readVerifiedAccount(mock({profile:false}).client),{id:'real-id',username:null});
});
test('auth callbacks defer SDK calls, and sign-out invalidates queued refreshes',async()=>{
  const m=mock(),tasks=[],changes=[];
  const stop=observeVerifiedAccount(m.client,a=>changes.push(a),()=>assert.fail('unexpected error'),fn=>tasks.push(fn));
  m.emit('SIGNED_IN',{});assert.equal(m.calls,0);await tasks.shift()();assert.deepEqual(changes,[{id:'real-id',username:'player_real'}]);
  m.emit('TOKEN_REFRESHED',{});m.emit('SIGNED_OUT',null);await tasks.shift()();assert.equal(changes.at(-1),null);assert.equal(m.calls,1);
  stop();assert.equal(m.unsubscribed,true);
});
test('OAuth return routes cannot redirect outside the app',()=>{
  assert.equal(safeReturnHash('#today'),'#today');assert.equal(safeReturnHash('#explore'),'#explore');assert.equal(safeReturnHash('https://example.test'),'#profile');assert.equal(safeReturnHash('#project/unsafe'),'#profile');
});
