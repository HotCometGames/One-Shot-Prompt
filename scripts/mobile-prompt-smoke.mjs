// Browser layout regression using only mocked auth/API, never live inference.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
const {chromium}=createRequire(import.meta.url)('playwright');
const port=5176,base='http://127.0.0.1:'+port,server=spawn(process.execPath,['serve.mjs',String(port)],{stdio:'ignore'});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
try{
 for(let i=0;i<50;i++){try{if((await fetch(base)).ok)break}catch{}await wait(100);}
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox']});
 try{
  for(const width of [320,360,390,430,1280]){
   const height=width===1280?800:760,page=await browser.newPage({viewport:{width,height},isMobile:width<500,hasTouch:width<500}),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/src/generated/supabase-client.js',r=>r.fulfill({contentType:'text/javascript',body:`export const supabase={getVerifiedAccount:async()=>({id:'test-user',username:'testplayer'}),observeAccount(){},accessToken:async()=>'user-token'};`}));
   const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
   await page.route('https://one-shot-prompt-staging-api.hotcometgames.workers.dev/**',r=>{
    const req=r.request();if(req.method()==='OPTIONS')return r.fulfill({status:204,headers:cors});
    const path=new URL(req.url()).pathname;
    const values={'/health':{generationEnabled:false},'/session':{id:'test-user',username:'testplayer'},'/challenge':{id:'99999999-1234-1234-1234-123456789abc',number:9,title:'Private creative beta v1',description:'Design an original playable browser game. Create a responsive interactive experience with clear controls and feedback.',promptLimit:600,provider:'groq',model:'openai/gpt-oss-120b',privateBeta:true,generationEnabled:true,startsAt:'2026-12-29T00:00:00Z',endsAt:'2099-12-30T00:00:00Z'},'/attempt':null,'/projects':[]};
    assert.ok(Object.hasOwn(values,path),'Unexpected request '+path);return r.fulfill({json:values[path],headers:cors});
   });
   await page.goto(base+'/?staging-test=1#today');
   await page.getByRole('button',{name:'START PROMPT'}).click();
   const input=page.locator('#prompt');await input.waitFor();
   const prompt='Create a pastel memory card matching puzzle with a timer, score, restart and large buttons. '.repeat(6).trim();
   assert.ok(prompt.length<=600);await input.fill(prompt);await input.focus();
   const compose=async()=>page.evaluate(()=>{const sel=s=>document.querySelector(s),rect=s=>sel(s).getBoundingClientRect().toJSON(),h=rect('.floating-challenge'),n=rect('#test-prompt-notice'),f=rect('.room-composer'),i=rect('#prompt'),b=rect('.room-send');return {h,n,f,i,b,doc:document.documentElement.scrollWidth,win:innerWidth,noticeFits:sel('#test-prompt-notice').scrollHeight<=sel('#test-prompt-notice').clientHeight+2,aria:sel('#prompt').getAttribute('aria-describedby')}});
   const verifyCompose=o=>{assert.ok(o.h.bottom<=o.n.top+1,JSON.stringify(o));assert.ok(o.n.bottom<=o.f.top+1,JSON.stringify(o));assert.ok(o.i.right<=o.b.left+1,JSON.stringify(o));for(const r of [o.h,o.n,o.f,o.i,o.b])assert.ok(r.left>=0&&r.right<=o.win+1,JSON.stringify(o));assert.ok(o.doc<=o.win+1,JSON.stringify(o));assert.ok(o.noticeFits);assert.equal(o.aria,'test-prompt-notice')};
   verifyCompose(await compose());assert.equal(await input.inputValue(),prompt);
   if(width<500){await page.setViewportSize({width,height:300});await input.scrollIntoViewIfNeeded();verifyCompose(await compose());}
   await page.getByRole('button',{name:'Send prompt'}).click();
   const consent=page.getByRole('button',{name:'I agree to send my prompt to Groq & take my shot'});await consent.waitFor();await consent.scrollIntoViewIfNeeded();
   const dialog=await page.evaluate(()=>{const d=document.querySelector('dialog'),b=document.querySelector('[data-confirm-generate]'),r=b.getBoundingClientRect(),dr=d.getBoundingClientRect(),range=document.createRange();range.selectNodeContents(b);return {button:r.toJSON(),dialog:dr.toJSON(),text:[...range.getClientRects()].map(x=>x.toJSON()),horizontal:d.scrollWidth<=d.clientWidth+2,viewport:innerWidth,whiteSpace:getComputedStyle(b).whiteSpace}});
   assert.ok(dialog.horizontal,JSON.stringify(dialog));assert.equal(dialog.whiteSpace,'normal');assert.ok(dialog.dialog.left>=0&&dialog.dialog.right<=dialog.viewport+1);for(const r of dialog.text)assert.ok(r.left>=dialog.button.left-1&&r.right<=dialog.button.right+1&&r.top>=dialog.button.top-1&&r.bottom<=dialog.button.bottom+1,JSON.stringify(dialog));
   await page.getByRole('button',{name:'Keep editing'}).click();assert.equal(await input.inputValue(),prompt);assert.deepEqual(errors,[]);
   console.log('PASS '+width+'px: no overlapping title/notice/composer, long prompt remains intact, wrapped consent, short viewport/reflow and cancel');
   await page.close();
  }
 }finally{await browser.close();}
}finally{server.kill();}
