import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {memory,maze,arcade} from './fixtures/beta-games.mjs';
import {screenBetaOutput} from '../backend/beta-output.mjs';
import {isolatedPreview} from '../src/live-services.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox']});
try{
  for(const width of [390,1280]){
    const page=await browser.newPage({viewport:{width,height:800}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
    const mount=async html=>{screenBetaOutput(html);await page.setContent('<iframe sandbox="allow-scripts" style="width:100%;height:600px"></iframe>');await page.locator('iframe').evaluate((f,h)=>f.srcdoc=h,isolatedPreview(html));const frame=page.frameLocator('iframe');await frame.locator('#score').waitFor();return frame;};
    let f=await mount(memory);await f.getByRole('button',{name:'Card 1'}).click();await f.getByRole('button',{name:'Card 3'}).click();assert.equal(await f.locator('#score').innerText(),'1');await f.getByRole('button',{name:'Restart'}).click();assert.equal(await f.locator('#score').innerText(),'0');
    f=await mount(maze);for(let i=0;i<2;i++){await f.getByRole('button',{name:'Right'}).click();await f.getByRole('button',{name:'Down'}).click();}assert.equal(await f.locator('#score').innerText(),'Win');await f.getByRole('button',{name:'Restart'}).click();assert.equal(await f.locator('#score').innerText(),'0');
    f=await mount(arcade);await f.getByRole('button',{name:'Right'}).click();assert.equal(await f.locator('#score').innerText(),'1');await f.getByRole('button',{name:'Left'}).click();await page.keyboard.press('ArrowLeft');assert.equal(await f.locator('#score').innerText(),'2');await f.getByRole('button',{name:'Restart'}).click();assert.equal(await f.locator('#score').innerText(),'0');assert.deepEqual(errors,[]);await page.close();
    console.log('PASS original mock fixtures: memory, maze, arcade scoring/win, restart, pointer and keyboard in sandbox at '+width+'px');
  }
}finally{await browser.close()}
