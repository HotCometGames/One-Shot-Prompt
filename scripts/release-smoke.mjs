import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {maze} from './fixtures/beta-games.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const port=5178,base='http://127.0.0.1:'+port,server=spawn(process.execPath,['serve.mjs',String(port)],{stdio:'ignore'});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
try{
 for(let i=0;i<50;i++){try{if((await fetch(base)).ok)break}catch{}await wait(100);}
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox']});
 try{
  const cid='99999999-1234-1234-1234-123456789abc',pid='87654321-1234-1234-1234-123456789abc',slug='a'.repeat(32);
  let complete=false,claimed=false,draft=false,submitted=false,publicApproved=false,guestCalls=0,generateCalls=0,liked=false,deleteCalls=0,deleted=false,retryMode=false,retryFailed=false,retryCalls=0;
  const card={id:pid,slug,challenge_id:cid,title:'Maze Game',description:'Reach the star',username:'testplayer',tags:['puzzle'],likes:0,plays:0,liked:false,published_at:'2026-12-31T00:00:00Z',content_url:'https://one-shot-prompt-staging-content.hotcometgames.workers.dev/html/'+slug};
  async function setup(width){
   const page=await browser.newPage({viewport:{width,height:780},isMobile:width<500,hasTouch:width<500}),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/src/generated/supabase-client.js',r=>r.fulfill({contentType:'text/javascript',body:`export const supabase={getVerifiedAccount:async()=>window.signed?{id:'test-user',username:'testplayer'}:null,observeAccount(){},accessToken:async()=>window.signed?'user-token':null,signInWithGoogleIdToken:async()=>{window.signed=true;},signOut:async()=>{window.signed=false;}};`}));
   await page.route('https://accounts.google.com/gsi/client',r=>r.fulfill({contentType:'application/javascript',body:`window.google={accounts:{id:{initialize(o){this.opts=o},renderButton(el){const b=document.createElement('button');b.textContent='Continue with Google';b.onclick=()=>this.opts.callback({credential:'mock'});el.append(b)}}}};`}));
   const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
   await page.route('https://one-shot-prompt-staging-api.hotcometgames.workers.dev/**',r=>{
    const req=r.request(),path=new URL(req.url()).pathname,auth=req.headers().authorization==='Bearer user-token',d=req.postDataJSON?.();
    if(req.method()==='OPTIONS')return r.fulfill({status:204,headers});
    let data;
    switch(path){
      case '/health':data={generationEnabled:false};break;
      case '/challenge':data={id:cid,number:1,title:'One Button',description:'Build a game controlled with only one button or tap.',promptLimit:600,provider:'groq',model:'openai/gpt-oss-120b',privateBeta:true,publicRelease:true,generationEnabled:true,startsAt:'2026-12-31T00:00:00Z',endsAt:'2099-01-01T00:00:00Z'};break;
      case '/session':data=auth&&!deleted?{id:'test-user',username:'testplayer'}:null;break;
      case '/profile':data=auth&&!deleted?{user:{id:'test-user',username:'testplayer'},projects:[],drafts:[],total_likes:0,total_projects:0}:null;break;
      case '/account/delete':assert.ok(auth);assert.deepEqual(d,{confirm:true});deleteCalls++;if(deleteCalls===1)return r.fulfill({status:403,json:{error:'Recent Google sign-in required.'},headers});deleted=true;complete=false;data={deleted:true,storageCleanup:'queued'};break;
      case '/projects':data=publicApproved?[{...card,liked,likes:liked?1:0}]:[];break;
      case '/beta/starters':data=[{id:'starter-maze',title:'Maze Switch',description:'Reviewed starter',likes:0,liked:false}];break;
      case '/guest':assert.equal(d.consent,'guest-release-v1');assert.equal(d.eligibility,'adult');guestCalls++;data={token:'guest-token',expiresAt:'2099-01-01T00:00:00Z'};break;
      case '/generate':assert.equal(req.headers()['x-guest-token'],'guest-token');if(retryMode&&!retryFailed){retryFailed=true;return r.fulfill({status:429,json:{error:'AI temporarily rate limited.'},headers});}if(retryMode){assert.equal(d.retry,true);retryCalls++;}assert.equal(d.consent,'guest-release-v1');assert.equal(d.eligibility,'adult');assert.equal(d.prompt,'Make a cozy café-management game with a penguin barista, randomized customers, upgrades, and a timer.');generateCalls++;complete=true;data={provider:'groq',attempt:{id:cid,status:'completed'}};break;
      case '/attempt':data=retryMode&&retryFailed&&!complete?{id:cid,challengeId:cid,status:'failed',retryable:true,failureReason:'provider_rate_limited'}:complete?{id:cid,challengeId:cid,status:'completed',claimed,title:draft?'Maze Game':'',description:draft?'Reach the star':'',tags:[]}:null;break;
      case '/attempt/preview':data={html:maze};break;
      case '/draft':draft=true;data={id:cid,challengeId:cid,status:'completed',claimed,title:d.title,description:d.description,tags:[]};break;
      case '/claim':assert.ok(auth);assert.equal(req.headers()['x-guest-token'],'guest-token');claimed=true;data={status:'claimed'};break;
      case '/project/save':assert.ok(auth&&claimed);submitted=true;data={id:pid,visibility:'private',moderationStatus:'pending'};break;
      case '/project':data={...card,liked,likes:liked?1:0};break;
      case '/vote':assert.ok(auth);liked=d.liked;data={liked};break;
      case '/play':data={counted:true};break;
      default:throw Error('Unexpected request '+path);
    }
    return r.fulfill({json:data,headers});
   });
   await page.route('https://one-shot-prompt-staging-content.hotcometgames.workers.dev/**',r=>r.fulfill({contentType:'text/html',body:maze}));
   await page.goto(base);return {page,errors};
  }
  const blocked=await setup(320);
  await blocked.page.getByRole('button',{name:'START PROMPT'}).click();await blocked.page.locator('#prompt').fill('Make a cozy café-management game with a penguin barista, randomized customers, upgrades, and a timer.');await blocked.page.getByRole('button',{name:'Send prompt'}).click();await blocked.page.locator('#release-eligibility').selectOption('under13');await blocked.page.getByRole('button',{name:'I agree to send my prompt to Groq & take my shot'}).click();assert.equal(guestCalls,0);assert.equal(generateCalls,0);
  await blocked.page.getByRole('link',{name:'Explore'}).click();await blocked.page.getByRole('button',{name:'Play Maze Switch'}).waitFor();await blocked.page.close();
  retryMode=true;const retried=await setup(390);const rp=retried.page;
  await rp.getByRole('button',{name:'START PROMPT'}).click();await rp.locator('#prompt').fill('Make a cozy café-management game with a penguin barista, randomized customers, upgrades, and a timer.');await rp.getByRole('button',{name:'Send prompt'}).click();await rp.locator('#release-eligibility').selectOption('adult');await rp.getByRole('button',{name:'I agree to send my prompt to Groq & take my shot'}).click();await rp.getByRole('button',{name:'Retry same prompt'}).waitFor();await rp.getByRole('button',{name:'Retry same prompt'}).click();assert.equal(await rp.locator('#prompt').inputValue(),'Make a cozy café-management game with a penguin barista, randomized customers, upgrades, and a timer.');await rp.getByRole('button',{name:'Send prompt'}).click();assert.equal(await rp.locator('#release-eligibility').count(),0);await rp.getByRole('button',{name:'I agree to send my prompt to Groq & take my shot'}).click();await rp.locator('iframe.preview').waitFor();assert.equal(retryCalls,1);assert.deepEqual(retried.errors,[]);await rp.close();retryMode=false;retryFailed=false;complete=false;guestCalls=0;generateCalls=0;
  const {page,errors}=await setup(390);
  await page.getByRole('button',{name:'START PROMPT'}).click();await page.locator('#prompt').fill('Make a cozy café-management game with a penguin barista, randomized customers, upgrades, and a timer.');await page.getByRole('button',{name:'Send prompt'}).click();await page.locator('#release-eligibility').selectOption('adult');await page.getByRole('button',{name:'I agree to send my prompt to Groq & take my shot'}).click();
  await page.locator('iframe.preview').waitFor();assert.equal(await page.locator('iframe.preview').getAttribute('sandbox'),'allow-scripts');assert.equal(await page.getByRole('button',{name:'Save to account'}).count(),1);
  const frame=page.frameLocator('iframe.preview');await frame.getByRole('button',{name:'Right'}).click();await frame.getByRole('button',{name:'Down'}).click();assert.equal(await frame.locator('#score').innerText(),'0');
  await page.reload();await page.getByRole('button',{name:'START PROMPT'}).click();await page.locator('iframe.preview').waitFor();
  await page.locator('[name="title"]').fill('Maze Game');await page.locator('textarea[name="description"]').fill('Reach the star');
  await page.getByRole('button',{name:'Save to account'}).click();await page.getByRole('button',{name:'Continue with Google'}).waitFor();assert.equal(await page.locator('#release-eligibility').count(),0);await page.getByRole('button',{name:'Continue with Google'}).click();await page.getByRole('button',{name:'Submit for review / publish'}).waitFor();assert.ok(claimed);
  await page.getByRole('button',{name:'Submit for review / publish'}).click();await page.getByText('Saved privately for moderation review.').waitFor();assert.ok(submitted);
  await page.getByRole('link',{name:'Explore'}).click();await page.getByRole('button',{name:'Play Maze Switch'}).waitFor();assert.equal(await page.getByRole('button',{name:'Play Maze Game'}).count(),0);
  publicApproved=true;await page.getByRole('link',{name:'Today'}).click();await page.getByRole('link',{name:'Explore'}).click();await page.getByRole('button',{name:'Play Maze Game'}).waitFor();await page.getByRole('button',{name:'Like Maze Game',exact:true}).first().click();await page.getByRole('button',{name:'Unlike Maze Game',exact:true}).first().waitFor();assert.ok(liked);
  await page.getByRole('link',{name:'Profile'}).click();await page.getByRole('button',{name:'Delete account',exact:true}).click();assert.equal(deleteCalls,0);await page.getByRole('button',{name:'Cancel',exact:true}).click();assert.equal(deleteCalls,0);await page.getByRole('button',{name:'Delete account',exact:true}).click();await page.getByRole('button',{name:'Yes, permanently delete my account'}).click();await page.getByRole('button',{name:'Continue with Google'}).click();await page.getByRole('button',{name:'Yes, permanently delete my account'}).waitFor();assert.equal(deleteCalls,1);await page.getByRole('button',{name:'Yes, permanently delete my account'}).click();await page.getByText('Account deleted. Associated game files are queued for secure cleanup.').waitFor();assert.equal(deleteCalls,2);assert.ok(deleted);
  assert.equal(guestCalls,1);assert.equal(generateCalls,1);assert.deepEqual(errors,[]);console.log('PASS clean root mobile: under13 denied without token/inference; guest editable consent, sandboxed preview, sign-in/claim, private until review, approved project Explore and vote; eligibility reused after reload; explicit deletion with fresh Google confirmation mocked');
 }finally{await browser.close()}
}finally{server.kill()}
