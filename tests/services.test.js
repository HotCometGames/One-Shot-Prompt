import test from 'node:test';
import assert from 'node:assert/strict';
import {createMockService,rank,tagsFrom} from '../src/services.js';
const store=()=>{const m=new Map();return {getItem:k=>m.get(k)||null,setItem:(k,v)=>m.set(k,v)}};
const clock=()=>new Date('2026-12-26T18:00:00Z');
test('one-shot guest generation, claim, publish and local persistence',async()=>{
 const storage=store(),api=createMockService(storage,clock,async()=>{}),c=await api.getChallenge();
 assert.equal(await api.getSession(),null);
 const a=await api.generate({challengeId:c.id,prompt:'Make gravity flip'});
 assert.equal(a.status,'complete');assert.equal(a.claimed,false);
 await assert.rejects(api.generate({challengeId:c.id,prompt:'second'}),/already used/);
 await api.saveDraft(c.id,{title:'My gravity game',description:'A tiny game',tags:['Game','game','physics']});
 await assert.rejects(api.publish(c.id),/Claim/);
 await api.signInDemo(c.id);
 const p=await api.publish(c.id);assert.equal(p.title,'My gravity game');assert.deepEqual(p.tags,['game','physics']);
 assert.equal((await api.publish(c.id)).id,p.id);
 const restored=createMockService(storage,clock);
 assert.equal((await restored.getProfile()).projects.some(x=>x.id===p.id),true);
 await restored.signOut();assert.equal(await restored.getSession(),null);
});
test('likes toggle, persist, and update sorted ranks',async()=>{
 const storage=store(),api=createMockService(storage,clock);const p=await api.getProject('gravity-switch');
 await api.toggleLike(p.id);assert.equal((await api.getProject(p.id)).likes,p.likes+1);
 const next=createMockService(storage,clock);assert.equal((await next.getProject(p.id)).liked,true);
 await next.toggleLike(p.id);assert.equal((await next.getProject(p.id)).likes,p.likes);
 const projects=await next.listProjects();assert.equal(rank(projects)[0].id,'pixel-drift');
});
test('tag normalization and next UTC day attempt',async()=>{
 assert.deepEqual(tagsFrom('Game,game,physics,art, space, hello, extra'),['game','physics','art','space','hello']);
 let date=clock();const api=createMockService(store(),()=>date,async()=>{});
 await api.generate({challengeId:'2026-12-26',prompt:'first'});
 date=new Date('2026-12-27T01:00:00Z');await api.generate({challengeId:'2026-12-27',prompt:'new day'});
});
