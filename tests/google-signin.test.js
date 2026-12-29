import test from 'node:test';
import assert from 'node:assert/strict';
import {makeNonce,mountGoogleButton} from '../src/google-signin.js';
import {createHash} from 'node:crypto';
test('GIS nonce is cryptographically random and hash equals Supabase SHA-256 convention',async()=>{
  const a=await makeNonce(),b=await makeNonce();
  assert.notEqual(a.raw,b.raw);
  assert.equal(a.hashed,createHash('sha256').update(a.raw).digest('hex'));
});
test('Google credential callback exchanges only once with the raw nonce',async()=>{
  let opts,called=0,success=0,rendered=0;
  const container={isConnected:true,clientWidth:280,replaceChildren(){}};
  const fake={initialize(v){opts=v},renderButton(target){assert.equal(target,container);rendered++}};
  await mountGoogleButton({container,clientId:'123456-abcd.apps.googleusercontent.com',auth:{async signInWithGoogleIdToken(token,nonce){
    assert.equal(token,'id-token');
    assert.equal(createHash('sha256').update(nonce).digest('hex'),opts.nonce);called++;
  }},onSuccess:()=>success++,onError:()=>assert.fail('sign-in failed'),load:async()=>fake});
  assert.equal(rendered,1);
  await opts.callback({credential:'id-token'});await opts.callback({credential:'id-token'});
  assert.equal(called,1);assert.equal(success,1);
});
