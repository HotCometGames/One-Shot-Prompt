import test from 'node:test';
import assert from 'node:assert/strict';
import {deleteOwnAccount} from './account-delete.mjs';
const user='11111111-1111-1111-1111-111111111111',session='22222222-2222-2222-2222-222222222222';
const now=1700000000000,t=now/1000;
const fixture={sub:user,session_id:session,role:'authenticated',exp:t+1000,amr:[{method:'oauth',timestamp:t-15}]};
const jwt=fields=>'header.'+Buffer.from(JSON.stringify(fields)).toString('base64url')+'.signature';
const bad=(status,message)=>{throw Object.assign(Error(message),{status});};
function setup(){const calls=[];return {calls,db:{rpc:async(...args)=>{calls.push(args);return{deleted:true}}}};}
test('only explicitly confirmed verified own user and fresh Google session trigger deletion',async()=>{
 const {db,calls}=setup();
 assert.deepEqual(await deleteOwnAccount({data:{confirm:true},user,token:jwt(fixture),db,bad,now}),{deleted:true,storageCleanup:'queued'});
 assert.deepEqual(calls,[['delete_own_account',{p_user:user,p_session:session}]]);
});
test('deletion fails closed for missing confirm, alternate target, invalid or stale/replayed claims',async()=>{
 const {db,calls}=setup();
 for(const [data,token] of [[{},jwt(fixture)],[{confirm:false},jwt(fixture)],[{confirm:true,userId:session},jwt(fixture)],[{confirm:true},'invalid'],[{confirm:true},jwt({...fixture,sub:session})],[{confirm:true},jwt({...fixture,session_id:'invalid'})],[{confirm:true},jwt({...fixture,is_anonymous:true})],[{confirm:true},jwt({...fixture,amr:[{method:'oauth',timestamp:t-301}],iat:t})],[{confirm:true},jwt({...fixture,amr:[{method:'token_refresh',timestamp:t}]})],[{confirm:true},jwt({...fixture,amr:[{method:'oauth',timestamp:t+200}]})]])await assert.rejects(deleteOwnAccount({data,user,token,db,bad,now}),e=>e.status===400||e.status===401);
 assert.equal(calls.length,0);
});
