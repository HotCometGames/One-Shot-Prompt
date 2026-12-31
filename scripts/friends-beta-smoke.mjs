import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
const {chromium}=createRequire(import.meta.url)('playwright');
const port=5177,base='http://127.0.0.1:'+port,server=spawn(process.execPath,['serve.mjs',String(port)],{stdio:'ignore'});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
try{
 for(let i=0;i<50;i++){try{if((await fetch(base)).ok)break}catch{}await wait(100);}
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox']});
 const voters=new Set(),errors=[];
 try{
  async function setup(token,width){
   const p=await browser.newPage({viewport:{width,height:780}});p.on('pageerror',e=>errors.push(e.message));
   await p.route('**/src/generated/supabase-client.js',r=>r.fulfill({contentType:'text/javascript',body:`export const supabase={getVerifiedAccount:async()=>sessionStorage.getItem('signed')?{id:'${token}',username:'${token}'}:null,observeAccount(){},accessToken:async()=>sessionStorage.getItem('signed')?'${token}':null,signInWithGoogleIdToken:async()=>sessionStorage.setItem('signed','yes'),signOut:async()=>sessionStorage.removeItem('signed')};`}));
   await p.route('https://accounts.google.com/gsi/client',r=>r.fulfill({contentType:'application/javascript',body:`window.google={accounts:{id:{initialize(o){this.opts=o},renderButton(el){const b=document.createElement('button');b.textContent='Continue with Google';b.onclick=()=>this.opts.callback({credential:'mock'});el.append(b)}}}};`}));
   const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
   await p.route('https://one-shot-prompt-staging-api.hotcometgames.workers.dev/**',r=>{
    const req=r.request(),path=new URL(req.url()).pathname,auth=req.headers().authorization==='Bearer '+token;if(req.method()==='OPTIONS')return r.fulfill({status:204,headers});
    let data;
    if(path==='/health')data={generationEnabled:false};
    else if(path==='/challenge')data=null;
    else if(path==='/session')data=auth?{id:token,username:token}:null;
    else if(path==='/beta/starters')data=[{id:'starter-memory',title:'Memory Garden',description:'Match pairs of cards.',likes:voters.size,liked:auth&&voters.has(token)},{id:'starter-maze',title:'Maze Switch',description:'Navigate the grid.',likes:0,liked:false},{id:'starter-arcade',title:'Neon Catch',description:'Collect stars.',likes:0,liked:false}];
    else if(path==='/beta/vote'){assert.ok(auth);const b=req.postDataJSON();assert.equal(b.id,'starter-memory');b.liked?voters.add(token):voters.delete(token);data={likes:voters.size,liked:b.liked};}
    else throw Error('Unexpected request '+path);
    return r.fulfill({json:data,headers});
   });
   await p.goto(base+'/?friends-beta=1#explore');
   await p.getByRole('heading',{name:'FRIENDS BETA',exact:true}).waitFor();return p;
  }
  const user1=await setup('player_one',390);
  await user1.getByRole('button',{name:'Play Memory Garden'}).click();
  await user1.locator('iframe.preview').waitFor();
  assert.equal(await user1.locator('iframe.preview').getAttribute('sandbox'),'allow-scripts');
  const game=user1.frameLocator('iframe.preview');await game.getByRole('button',{name:'Card 1'}).click();await game.getByRole('button',{name:'Card 3'}).click();assert.equal(await game.locator('#score').innerText(),'1');
  await user1.getByRole('button',{name:'Like Memory Garden',exact:true}).click();await user1.locator('#release-eligibility').selectOption('adult');await user1.getByRole('button',{name:'Continue to Google'}).click();await user1.getByRole('button',{name:'Continue with Google'}).click();
  await user1.getByRole('button',{name:'@player_one'}).waitFor();
  await user1.getByRole('button',{name:'Like Memory Garden',exact:true}).click();await user1.getByRole('button',{name:'Unlike Memory Garden',exact:true}).waitFor();
  assert.equal(voters.size,1);
  const user2=await setup('player_two',1280);
  await user2.getByRole('button',{name:'Like Memory Garden',exact:true}).first().click();await user2.locator('#release-eligibility').selectOption('adult');await user2.getByRole('button',{name:'Continue to Google'}).click();await user2.getByRole('button',{name:'Continue with Google'}).click();await user2.getByRole('button',{name:'@player_two'}).waitFor();
  await user2.getByRole('button',{name:'Like Memory Garden',exact:true}).first().click();await user2.getByRole('button',{name:'Unlike Memory Garden',exact:true}).first().waitFor();assert.equal(voters.size,2);
  await user1.reload();await user1.getByRole('button',{name:'Unlike Memory Garden',exact:true}).waitFor();assert.match(await user1.getByRole('button',{name:'Unlike Memory Garden',exact:true}).innerText(),/2/);
  await user1.getByRole('button',{name:'Unlike Memory Garden',exact:true}).click();await user1.getByRole('button',{name:'Like Memory Garden',exact:true}).waitFor();assert.equal(voters.size,1);
  await user2.reload();await user2.getByRole('button',{name:'Unlike Memory Garden',exact:true}).first().waitFor();assert.match(await user2.getByRole('button',{name:'Unlike Memory Garden',exact:true}).first().innerText(),/1/);
  assert.deepEqual(errors,[]);console.log('PASS friends beta anonymous playable starter, two mocked Google accounts, real API vote/unvote state, persistence and cross-user count');
 }finally{await browser.close();}
}finally{server.kill();}
