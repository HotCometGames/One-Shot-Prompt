import test from 'node:test';
import assert from 'node:assert/strict';
import {createLiveService,runInference} from '../src/live-services.js';
const id='12345678-1234-1234-1234-123456789abc',project='87654321-1234-1234-1234-123456789abc';
const json=v=>new Response(JSON.stringify(v),{headers:{'Content-Type':'application/json'}});
const card={id:project,slug:'a'.repeat(32),challenge_id:id,title:'Real result',description:'A project',username:'player',tags:[],likes:2,plays:1,content_url:'https://content.example/html/'+'a'.repeat(32)};
test('live adapter holds guest identity, verifies generation from backend, claims, saves privately, and votes',async()=>{
  let token=null,generated=false,claimed=false,voted=false,stored;
  const storage={getItem(){return stored},setItem(k,v){stored=v},removeItem(){stored=null}};
  const request=async(url,options)=>{
    const u=new URL(url),data=options.body?JSON.parse(options.body):null;
    if(u.pathname==='/guest')return json({token:'signed-guest',expiresAt:'2999-01-01T00:00:00Z'});
    if(u.pathname==='/generate'){assert.equal(options.headers['X-Guest-Token'],'signed-guest');assert.equal(data.prompt,'Hello');return json({provider:'huggingface',ticket:'one-ticket',spaceOrigin:'https://example.hf.space'});}
    if(u.pathname==='/attempt')return json(generated?{id,challengeId:id,status:'completed',claimed}:null);
    if(u.pathname==='/claim'){assert.equal(options.headers['X-Guest-Token'],'signed-guest');assert.equal(options.headers.Authorization,'Bearer verified-user');claimed=true;return json({status:'claimed'});}
    if(u.pathname==='/project/save')return json({id:project,moderationStatus:'pending',visibility:'private'});
    if(u.pathname==='/project/publish')assert.fail('unmoderated project cannot publish');
    if(u.pathname==='/project')return json(card);
    if(u.pathname==='/vote'){assert.equal(data.projectId,project);assert.equal(data.liked,true);voted=true;return json({liked:true})}
    if(u.pathname==='/attempt/preview')return json({html:'<html><body>hello</body></html>'});
    throw Error(url);
  };
  const service=createLiveService({apiUrl:'https://api.example',contentOrigin:'https://content.example',auth:{accessToken:async()=>token},storage,fetcher:request,inference:async({ticket,prompt})=>{assert.equal(ticket,'one-ticket');assert.equal(prompt,'Hello');generated=true;}});
  assert.equal(await service.getAttempt(id),null);
  assert.equal((await service.generate({challengeId:id,prompt:'Hello'})).status,'complete');
  assert.match(await service.preview(id),/connect-src 'none'/);
  token='verified-user';assert.equal((await service.claim(id)).status,'claimed');assert.equal(stored,null);
  assert.equal((await service.publish(id)).visibility,'private');
  assert.equal(await service.toggleLike(project),true);assert.ok(voted);
  assert.equal(service.contentUrl(await service.getProject(project)),card.content_url);
  assert.equal(service.contentUrl({...card,contentUrl:'https://evil.example/html/'+card.slug}),null);
});
test('Gradio API streams completion without trusting arbitrary generated HTML',async()=>{
  let count=0;
  await runInference({spaceOrigin:'https://example.hf.space',ticket:'ticket',prompt:'a',fetcher:async(url,options)=>{
    if(count++===0){assert.equal(options.method,'POST');return json({event_id:'evt'});}
    assert.match(url,/generate\/evt$/);return new Response('event: complete\ndata: ["completed"]\n\n',{headers:{'Content-Type':'text/event-stream'}});
  }});
  assert.equal(count,2);
});
test('server-side Groq client waits for verified attempt without calling browser inference',async()=>{
  let called=0,complete=false;
  const storage={getItem:()=>null,setItem(){},removeItem(){}};
  const service=createLiveService({apiUrl:'https://api.example',contentOrigin:'https://content.example',auth:{accessToken:async()=>'user-token'},storage,
    fetcher:async url=>{
      const u=new URL(url);
      if(u.pathname==='/generate'){complete=true;return json({provider:'groq',attempt:{id,challengeId:id,status:'completed'}});}
      if(u.pathname==='/attempt')return json({id,challengeId:id,status:complete?'completed':'generating'});
      throw Error(url);
    },inference:async()=>called++});
  assert.equal((await service.generate({challengeId:id,prompt:'Make a game'})).status,'complete');assert.equal(called,0);
});
