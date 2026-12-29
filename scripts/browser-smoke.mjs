// Optional browser-level smoke test. Requires Playwright and Chromium.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium }=createRequire(import.meta.url)('playwright');
import { spawn } from 'node:child_process';
const port=5175,base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['serve.mjs',String(port)],{stdio:'ignore'});
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
try{
  for(let i=0;i<50;i++){try{if((await fetch(base)).ok)break}catch{}await wait(100);}
  const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox']});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844}}), errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    // With the external auth SDK intercepted, verify the existing game UI
    // entry point and that the OAuth replacement invokes the ID-token API.
    let signedIn=false, mockName='player_'+'a'.repeat(32);
    await page.route('**/src/generated/supabase-client.js',route=>route.fulfill({contentType:'text/javascript',body:`
      export const supabase={getVerifiedAccount:async()=>sessionStorage.getItem('mock_signed_in')?{id:'test-user',username:window.__mockName||sessionStorage.getItem('mock_username')||'player_'+'a'.repeat(32)}:null,observeAccount(){},accessToken:async()=>sessionStorage.getItem('mock_signed_in')?'user-token':null,signInWithGoogleIdToken:async(token,nonce)=>{if(token!=='test-id-token'||nonce.length!==64)throw Error('Invalid mock credential');window.__signedIn=true;sessionStorage.setItem('mock_signed_in','yes');},signOut:async()=>{window.__signedIn=false;sessionStorage.removeItem('mock_signed_in');}};
    `}));
    await page.route('https://accounts.google.com/gsi/client',route=>route.fulfill({contentType:'application/javascript',body:`window.google={accounts:{id:{initialize(o){this.opts=o;},renderButton(el){const b=document.createElement('button');b.textContent='Continue with Google';b.onclick=()=>this.opts.callback({credential:'test-id-token'});el.append(b)}}}};`}));
    await page.route('https://one-shot-prompt-staging-api.hotcometgames.workers.dev/**',async route=>{
      const req=route.request(),headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST,OPTIONS'};
      if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
      assert.equal(new URL(req.url()).pathname,'/profile/username');
      assert.equal(req.headers().authorization,'Bearer user-token');
      const {username}=req.postDataJSON();
      if(username==='taken')return route.fulfill({status:409,json:{error:'Taken'},headers});
      mockName=username;
      await page.evaluate(name=>{window.__mockName=name;sessionStorage.setItem('mock_username',name)},username);
      return route.fulfill({json:{id:'test-user',username:mockName},headers});
    });
    await page.goto(base);
    await page.getByRole('button',{name:'START PROMPT'}).click();
    await page.locator('#prompt').fill('Make a game.');
    await page.getByRole('button',{name:'Send prompt'}).click();
    await page.getByRole('button',{name:'Take my shot'}).click();
    await page.locator('iframe.preview').waitFor();
    assert.equal(await page.locator('iframe.preview').getAttribute('sandbox'),'allow-scripts');
    assert.match(await page.locator('.demo-note').innerText(),/Demo result/);
    await page.getByRole('link',{name:'Profile'}).click();
    await page.getByRole('button',{name:'Sign in with Google'}).click();
    await page.getByRole('button',{name:'Continue with Google'}).click();
    await page.getByRole('heading',{name:'CHOOSE YOUR USERNAME'}).waitFor();
    await page.getByRole('link',{name:'Explore'}).click();
    await page.getByRole('heading',{name:'CHOOSE YOUR USERNAME'}).waitFor();
    await page.locator('#username-input').fill('admin_1');
    await page.getByRole('button',{name:'Create username'}).click();
    await page.getByRole('alert').filter({hasText:'reserved'}).waitFor();
    await page.locator('#username-input').fill('taken');
    await page.getByRole('button',{name:'Create username'}).click();
    await page.getByRole('alert').filter({hasText:'already taken'}).waitFor();
    await page.locator('#username-input').fill('Cool_Player');
    await page.getByRole('button',{name:'Create username'}).click();
    await page.getByRole('heading',{name:'@cool_player'}).waitFor();
    await page.locator('#username-input').fill('New_Player');
    await page.getByRole('button',{name:'Save username'}).click();
    await page.getByRole('heading',{name:'@new_player'}).waitFor();
    await page.reload();
    await page.getByRole('heading',{name:'@new_player'}).waitFor();
    assert.equal(mockName,'new_player');
    signedIn=true;
    await page.getByRole('link',{name:'Explore'}).click();
    await page.locator('.arcade-grid').waitFor();
    await page.getByRole('link',{name:'Profile'}).click();
    await page.getByText('Signed in with Google · Supabase account').waitFor();
    assert.equal(errors.length,0,errors.join('\n'));assert.ok(signedIn);
    console.log('PASS mobile browser demo and mocked GIS sign-in flow');
    await page.close();

    const livePage=await browser.newPage({viewport:{width:1280,height:800}}), liveErrors=[];
    livePage.on('pageerror',e=>liveErrors.push(e.message));
    let complete=false,claimed=false,liked=false,meta=false,reviewed=false,hfCalled=false;
    const provider=process.env.SMOKE_PROVIDER==='huggingface'?'huggingface':'groq';
    const cid='99999999-1234-1234-1234-123456789abc', pid='87654321-1234-1234-1234-123456789abc';
    const fakeCard={id:pid,slug:'a'.repeat(32),challenge_id:cid,title:'Test published game',description:'Test description',username:'testplayer',tags:[],likes:liked?1:0,plays:1,liked:false,published_at:'2026-12-29T00:00:00Z',content_url:'https://content.example/html/'+'a'.repeat(32)};
    await livePage.route('**/src/game-config.js',route=>route.fulfill({contentType:'text/javascript',body:"export const GAME_CONFIG={mode:'live',apiUrl:'https://api.example',contentOrigin:'https://content.example',googleClientId:'123456-example.apps.googleusercontent.com'};"}));
    await livePage.route('**/src/generated/supabase-client.js',route=>route.fulfill({contentType:'text/javascript',body:`
      export const supabase={getVerifiedAccount:async()=>window.__signedIn?{id:'test-user',username:'testplayer'}:null,observeAccount(){},accessToken:async()=>window.__signedIn?'user-token':null,signInWithGoogleIdToken:async()=>{window.__signedIn=true;},signOut:async()=>{window.__signedIn=false;}};
    `}));
    await livePage.route('https://accounts.google.com/gsi/client',route=>route.fulfill({contentType:'application/javascript',body:`window.google={accounts:{id:{initialize(o){this.opts=o;},renderButton(el){const b=document.createElement('button');b.textContent='Continue with Google';b.onclick=()=>this.opts.callback({credential:'test-id-token'});el.append(b)}}}};`}));
    const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
    await livePage.route('https://api.example/**',async route=>{
      const req=route.request(),u=new URL(req.url()),data=req.postDataJSON?.();
      if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
      let out;
      switch(u.pathname){
        case '/health':out={generationEnabled:true};break;
        case '/challenge':out={id:cid,number:1,title:'Live challenge',description:'Build something',promptLimit:1500,provider,model:provider==='groq'?'openai/gpt-oss-120b':'Qwen/test',generationEnabled:true,startsAt:'2026-12-29T00:00:00Z',endsAt:'2099-12-30T00:00:00Z'};break;
        case '/projects':out=[{...fakeCard,liked,likes:liked?1:0}];break;
        case '/guest':out={token:'guest-token',expiresAt:'2099-12-30T00:00:00Z'};break;
        case '/generate':if(provider==='groq'){complete=true;out={provider,attempt:{id:cid,challengeId:cid,status:'completed'}};}else out={provider,ticket:'ticket',spaceOrigin:'https://test.hf.space'};break;
        case '/attempt':out=complete?{id:cid,challengeId:cid,status:'completed',claimed,title:meta?'My game':'',description:meta?'My description':'',tags:[]}:null;break;
        case '/attempt/preview':out={html:'<html><body>Verified test output</body></html>'};break;
        case '/draft':meta=true;out={id:cid,challengeId:cid,status:'completed',claimed,title:data.title,description:data.description,tags:[]};break;
        case '/claim':claimed=true;out={status:'claimed'};break;
        case '/session':out={id:'test-user',username:'testplayer'};break;
        case '/project/save':out={id:pid,visibility:'private',moderationStatus:'pending'};break;
        case '/project':out={...fakeCard,liked,likes:liked?1:0};break;
        case '/vote':liked=data.liked;out={liked};break;
        case '/play':out={counted:true};break;
        case '/profile':out={user:{id:'test-user',username:'testplayer'},projects:[],drafts:[],total_likes:0,total_projects:0};break;
        case '/moderation/queue':out=reviewed?[]:[{id:pid,title:'Pending test submission',description:'Review me'}];break;
        case '/moderation/preview':out={html:'<html><body>Moderation preview</body></html>',review:{projectId:pid,title:'Pending test submission',description:'Review me',htmlHash:'c'.repeat(64),tags:[]}};break;
        case '/moderation/decision':assert.equal(data.status,'approved');assert.equal(data.review.title,'Pending test submission');reviewed=true;out={updated:true};break;
        default:throw Error(u.pathname);
      }
      return route.fulfill({json:out,headers:cors});
    });
    await livePage.route('https://test.hf.space/**',route=>{
      if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
      hfCalled=true;if(route.request().method()==='POST')return route.fulfill({json:{event_id:'evt'},headers:cors});
      complete=true;return route.fulfill({body:'event: complete\ndata: ["completed"]\n\n',contentType:'text/event-stream',headers:cors});
    });
    await livePage.route('https://content.example/**',route=>route.fulfill({body:'<html><body>Published test content</body></html>',contentType:'text/html'}));
    await livePage.goto(base);
    await livePage.getByRole('button',{name:'START PROMPT'}).click();
    await livePage.locator('#prompt').fill('Make a game.');
    await livePage.getByRole('button',{name:'Send prompt'}).click();
    await livePage.getByRole('button',{name:'Take my shot'}).click();
    await livePage.locator('.demo-note').waitFor();
    assert.match(await livePage.locator('.demo-note').innerText(),/Verified AI-generated/);
    assert.match(await livePage.locator('iframe.preview').getAttribute('srcdoc'),/connect-src 'none'/);
    await livePage.locator('[name="title"]').fill('My game');
    await livePage.locator('textarea[name="description"]').fill('My description');
    await livePage.getByRole('button',{name:'Save to account'}).click();
    await livePage.getByRole('button',{name:'Continue with Google'}).click();
    await livePage.getByRole('button',{name:'Submit for review / publish'}).click();
    await livePage.getByText('Saved privately for moderation review.').waitFor();
    await livePage.getByRole('link',{name:'Explore'}).click();
    await livePage.getByRole('button',{name:'Like Test published game'}).first().click();
    await livePage.getByRole("button",{name:"Unlike Test published game"}).first().waitFor();
    assert.ok(liked);
    await livePage.evaluate(()=>{location.hash='moderation';});
    await livePage.getByRole('button',{name:'Open verified preview'}).click();
    await livePage.getByText('Exact submission under review').waitFor();
    assert.equal(await livePage.locator('iframe.preview').getAttribute('sandbox'),'allow-scripts');
    assert.match(await livePage.locator('iframe.preview').getAttribute('srcdoc'),/connect-src 'none'/);
    await livePage.getByRole('button',{name:'Approve reviewed version'}).click();
    await livePage.getByRole('button',{name:'Confirm decision'}).click();
    await livePage.getByText('No projects awaiting review.').waitFor();
    assert.ok(reviewed);
    assert.equal(hfCalled,provider==='huggingface');
    assert.equal(liveErrors.length,0,liveErrors.join('\n'));
    console.log('PASS desktop live-mode '+provider+' generation, claim, moderation and voting with mocked external services including manual moderator review');
  }finally{await browser.close();}
}finally{server.kill();}
