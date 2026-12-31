import {RELEASE_CONSENT,eligibleBand} from './release-consent.js';
import {readEligibility,rememberEligibility,resetEligibility} from './eligibility-preference.js';
import {STAGING_TEST_PROMPT,BETA_CONSENT,validateBetaPrompt} from './staging-test.js?v=daily-release-1';
import {needsUsername,normalizeUsername,USERNAME_RULES} from './username.js';
import { api as demoApi, rank, tagsFrom } from './services.js';
import { GAME_CONFIG } from './game-config.js';
import { createLiveService } from './live-services.js?v=eligibility-2';
import { mountGoogleButton } from './google-signin.js';
let api=demoApi;
const friendsBeta=GAME_CONFIG.mode!=='live'&&new URL(location.href).searchParams.get('friends-beta')==='1';
const privateTest=friendsBeta||GAME_CONFIG.mode!=='live'&&new URL(location.href).searchParams.get('staging-test')==='1';
const releaseMode=GAME_CONFIG.mode==='release'&&!privateTest&&new URL(location.href).searchParams.get('demo')!=='1';
const live=GAME_CONFIG.mode==='live'||privateTest||releaseMode;
import { safeReturnHash } from './auth-account.js';
import { agents, agentScreen, agentRoom, animateRoom, paintAgents, fitPromptWordmark } from './agents.js?v=pixel-logo-3';
import { paintArcadeTitles, fitArcadeTitles } from './arcade-title.js?v=native-1';
const app=document.querySelector('#app'), dialog=document.querySelector('#dialog'), dc=document.querySelector('#dialog-content'), accountButton=document.querySelector('#account-button');
const esc = v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icons={heart:'♡',play:'▶',share:'↗',refresh:'↻',expand:'⛶',clock:'◷'};
const state={consent:null,challenge:null,session:null,attempt:null,projects:[],sort:'trending',tag:'all',showDaily:false,showAll:false,prompt:privateTest?STAGING_TEST_PROMPT:'',started:false,loading:false,authReason:'',renderId:0,retrying:false};
let toastTimer;
let realAuth=null, realAccount=null, authStatus='loading';
let generationReady=false, signInRevision=0, releaseEligibility=null, pendingSignInReason=null;
function refreshReleaseEligibility(){if(GAME_CONFIG.mode==='release')try{releaseEligibility=readEligibility(localStorage,sessionStorage)}catch{releaseEligibility=null;}return releaseEligibility;}
refreshReleaseEligibility();
function rememberReleaseEligibility(v){try{releaseEligibility=rememberEligibility(v,localStorage,sessionStorage)}catch{releaseEligibility=eligibleBand(v)?v:'ineligible';}}
function clearReleaseEligibility(){try{resetEligibility(localStorage,sessionStorage)}catch{}releaseEligibility=null;}
const returnKey='one-shot-prompt:oauth-return';
function updateAccountButton(){
  const username=needsUsername(realAccount?.username)?null:realAccount.username;
  accountButton.textContent=realAccount?(username?'@'+(username.length>12?username.slice(0,9)+'…':username):'My account'):(realAuth?'Sign in':state.session?'@'+state.session.handle:'Sign in');
  accountButton.title=username?'@'+username:realAccount?'My account':'Sign in';
}
function setAccount(account,status='ready'){
  if(account?.id!==realAccount?.id){state.review=null;if(privateTest){state.challenge=null;state.attempt=null;state.started=false;generationReady=false;}if(dialog.open&&dc.querySelector('[data-account-editor]'))closeModal();}
  const changed=JSON.stringify(realAccount)!==JSON.stringify(account)||authStatus!==status;
  realAccount=account;authStatus=status;updateAccountButton();
  if(account&&needsUsername(account.username)&&route().tab!=='profile')location.hash='profile';
  // A token refresh must never reset the composer or erase unsaved metadata.
  if(changed&&['profile','moderation'].includes(route().tab)&&!route().id)void render();
}
async function initializeAuth(){
  const callback=new URL(location.href);
  const hasCode=callback.searchParams.has('code');
  const hasError=callback.searchParams.has('error')||callback.searchParams.has('error_code')||callback.searchParams.has('error_description');
  if(hasCode||hasError){
    let target='#profile';
    try{target=safeReturnHash(sessionStorage.getItem(returnKey));sessionStorage.removeItem(returnKey)}catch{}
    history.replaceState(null,'',callback.pathname+callback.search+target);
  }
  try{
    ({supabase:realAuth}=await import('./generated/supabase-client.js'));
    try{setAccount(await realAuth.getVerifiedAccount())}catch{setAccount(null,'error')}
    realAuth.observeAccount(account=>setAccount(account),()=>setAccount(null,'error'));
    if(hasError||(hasCode&&!realAccount))toast('Google sign-in did not finish. Please try again.');
  }catch{
    setAccount(null,realAuth?'error':'unavailable');
    if(hasCode||hasError)toast('Google sign-in could not finish. Please try again.');
  }finally{
    // Remove only OAuth callback parameters after the SDK has exchanged the code.
    if(hasCode||hasError){
      const clean=new URL(location.href);
      for(const key of ['code','error','error_code','error_description'])clean.searchParams.delete(key);
      history.replaceState(null,'',clean.pathname+clean.search+clean.hash);
    }
  }
}
async function beginGoogleSignIn(){
  const container=dc.querySelector('[data-google-button]');
  if(!container||!realAuth)return;
  const revision=++signInRevision,active=()=>dialog.open&&container.isConnected&&revision===signInRevision;
  try{
    await mountGoogleButton({container,clientId:GAME_CONFIG.googleClientId,auth:realAuth,active,
      onSuccess:async()=>{
        const deleting=state.authReason==='delete',claim=!deleting&&(state.authReason==='claim'||(live&&state.attempt?.status==='complete'&&!state.attempt.claimed));
        setAccount(await realAuth.getVerifiedAccount());
        if(deleting){closeModal();if(realAccount?.id!==state.deleteAccountId){toast('Account changed. Nothing was deleted.');state.deleteAccountId=null;await render();return;}openDeleteConfirmation();return;}
        if(live&&claim&&state.challenge){
          try{
            const result=await api.claim(state.challenge.id);
            if(result?.status==='conflict')toast('This account already used its shot today. Your existing entry was preserved.');
            else if(result?.status==='claimed')toast('Your creation is saved to your account.');
          }catch(err){toast(err.message);}
        }else toast('Signed in.');
        closeModal();if(privateTest)await startGame();else await render();
      },
      onError:()=>{toast('Google sign-in did not finish. Reopen the login menu to retry.');}
    });
  }catch{if(active())container.textContent='Google sign-in could not load. Close and try again.';}
}

const settingsKey='one-shot-prompt:settings';
let preferences={sound:false,motion:true};
try{preferences={...preferences,...JSON.parse(localStorage.getItem(settingsKey)||'{}')}}catch{}
let audioContext;
function applyPreferences(){
  document.documentElement.classList.toggle('reduce-motion',!preferences.motion);
  const sound=document.querySelector('[data-sound]');
  sound?.setAttribute('aria-pressed',String(preferences.sound));
  sound?.setAttribute('aria-label',preferences.sound?'Sound effects on':'Sound effects off');
  sound?.setAttribute('title',preferences.sound?'Mute arcade sound effects':'Enable arcade sound effects');
  sound?.classList.toggle('sound-on',preferences.sound);
}
function savePreferences(){try{localStorage.setItem(settingsKey,JSON.stringify(preferences))}catch{}applyPreferences()}
function beep(frequency=420,duration=.07){
  if(!preferences.sound)return;
  try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;audioContext??=new AC();if(audioContext.state==='suspended')audioContext.resume().catch(()=>{});const t=audioContext.currentTime,o=audioContext.createOscillator(),g=audioContext.createGain();o.type='square';o.frequency.value=frequency;g.gain.setValueAtTime(.025,t);g.gain.exponentialRampToValueAtTime(.001,t+duration);o.connect(g);g.connect(audioContext.destination);o.start(t);o.stop(t+duration)}catch{}
}
function rulesPanel(){return `<section class="rules-panel"><h2><span aria-hidden="true">[?]</span> HOW TO PLAY</h2><ol><li><b>01</b><div><strong>READ THE PROMPT</strong><p>A new challenge arrives every day.</p></div></li><li><b>02</b><div><strong>TAKE YOUR SHOT</strong><p>Send one carefully written prompt. No retries.</p></div></li><li><b>03</b><div><strong>PLAY & SHARE</strong><p>Save your project, share it, and vote in Explore.</p></div></li></ol></section>`}
// The menu and settings share the arcade cabinet frame used for sign-in.
function terminalArcadePanel(title,content,theme){
  openModal(`<div class="auth-marquee"><span id="terminal-dialog-title">${title}</span><button class="close" data-close aria-label="Close">×</button></div><div class="auth-bezel"><div class="auth-screen terminal-menu-screen">${content}</div></div><div class="auth-base" aria-hidden="true"><div class="arcade-joystick"></div><div class="arcade-buttons"><i></i><i></i></div><span>●</span></div>`,theme);
}
function openSettings(){
  terminalArcadePanel('TERMINAL SETTINGS',`<div class="terminal-settings-intro">${terminalMascot()}<p>Sound & animation</p></div><div class="setting-row"><span>Sound effects</span><button class="button outline" data-setting-sound aria-pressed="${preferences.sound}">${preferences.sound?'ON':'OFF'}</button></div><div class="setting-row"><span>Scene animation</span><button class="button outline" data-setting-motion aria-pressed="${preferences.motion}">${preferences.motion?'ON':'OFF'}</button></div><p class="terminal-motion-note">System reduced-motion preference is always respected.</p>${releaseMode?'<div class="setting-row"><span>Eligibility &amp; privacy</span><button class="button outline" data-reset-eligibility>Reset saved eligibility</button></div>':''}<button class="button primary wide" data-close>DONE ▸</button>`,'arcade-settings');
}
function openMenu(){
  const active=route().tab;
  const entries=[['today','DAILY PROMPT','▸'],['explore','EXPLORE','★'],['profile','PROFILE','♥']];
  terminalArcadePanel('TERMINAL MENU',`<div class="terminal-menu-agent" aria-hidden="true">${arcadeMascot('claude','mascot-play')}${terminalMascot()}${arcadeMascot('deepseek','mascot-play delayed')}</div><nav class="terminal-menu-links" aria-label="Terminal navigation">${entries.map(([tab,label,icon])=>`<a href="#${tab}" data-menu-nav class="${active===tab?'active':''}"${active===tab?' aria-current="page"':''}><span aria-hidden="true" class="terminal-menu-icon">${icon}</span><span>${label}</span><span aria-hidden="true" class="terminal-menu-arrow">›</span></a>`).join('')}</nav><button class="button outline wide terminal-menu-settings" data-settings><span class="pixel-gear" aria-hidden="true"></span> SETTINGS</button>${rulesPanel()}`,'arcade-menu');
}
applyPreferences();

function toast(message){const t=document.querySelector('#toast');t.textContent=message;t.classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('visible'),3100)}
function route(){const value=location.hash.slice(1)||(friendsBeta?'explore':'today');return value.startsWith('project/')?{tab:'explore',id:decodeURIComponent(value.slice(8))}:{tab:['today','explore','profile','moderation'].includes(value)?value:'today'}}
function navigate(tab){location.hash=tab}
function fmtDate(day){const date=new Date(day+'T00:00:00Z');return Number.isNaN(+date)?'':new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',timeZone:'UTC'}).format(date)}
function clockText(){const ms=Math.max(0,Date.parse(state.challenge?.deadline||0)-Date.now());return [Math.floor(ms/3600000),Math.floor(ms/60000)%60,Math.floor(ms/1000)%60].map(n=>String(n).padStart(2,'0')).join(':')}
function updateClock(){const t=document.querySelector('[data-countdown]');if(t)t.textContent=clockText()}
setInterval(()=>{updateClock();const b=app.querySelector('[data-next-day]');if(b)b.disabled=Date.now()<Date.parse(state.challenge?.deadline||0);},1000);
let dailyRefresh=false;
setInterval(async()=>{if(!releaseMode||dailyRefresh||state.loading||dialog.open||route().tab!=='today'||state.attempt?.status==='complete'||(state.challenge&&Date.parse(state.challenge.deadline)>Date.now()))return;dailyRefresh=true;try{await startGame()}finally{dailyRefresh=false}},30000);
const sectionTitle=(title,sub='')=>`<div class="section-heading"><h2>${title}</h2>${sub?'<p>'+sub+'</p>':''}</div>`;
const avatar = a => `<span class="avatar" style="--avatar:${esc(a.color)}">${esc(a.initials)}</span>`;
const tagList = tags => tags.map(t=>`<span class="tag">${esc(t)}</span>`).join('');
function thumbnail(kind){const art={gravity:'<i class="block b1"></i><i class="block b2"></i><i class="goal"></i><b>↕</b><i class="floor"></i>',garden:'<i class="moon"></i><i class="plant p1">✿</i><i class="plant p2">✿</i><i class="plant p3">✿</i>',bounce:'<i class="bounce-ball"></i><i class="floor"></i><i class="ceiling"></i><b>↑</b>',orbit:'<i class="ring r1"></i><i class="ring r2"></i><i class="ring r3"></i><i class="sun"></i><i class="satellite"></i>',sort:'<i class="sort-block"></i><i class="bin red"></i><i class="bin yellow"></i><i class="bin green"></i>',stars:'<i class="star s1">✦</i><i class="star s2">✧</i><i class="star s3">✦</i><i class="star s4">✧</i><i class="star s5">✦</i>'};return `<div class="thumb ${kind}" aria-hidden="true">${art[kind]||art.gravity}</div>`}
const likeButton=p=>`<button class="like ${p.liked?'liked':''}" data-like="${esc(p.id)}" aria-pressed="${p.liked}" aria-label="${p.liked?'Unlike':'Like'} ${esc(p.title)}"><span aria-hidden="true">${p.liked?'♥':'♡'}</span> <span>${p.likes}</span></button>`;
function projectCard(p){return `<article class="project-card"><button class="thumb-button" data-open="${esc(p.id)}" aria-label="Play ${esc(p.title)}">${thumbnail(p.kind)}<span class="play-chip">▶ Play</span></button><div class="project-body"><button class="title-link" data-open="${esc(p.id)}">${esc(p.title)}</button><div class="byline">${avatar(p.author)} @${esc(p.author.handle)}</div><p class="project-description">${esc(p.description)}</p><div class="card-bottom"><div class="tags">${tagList(p.tags)}</div>${likeButton(p)}</div></div></article>`}
function table(list, expanded, type){return `<div class="leaderboard"><div class="leader-head"><span>RANK</span><span>PROJECT</span><span>LIKES</span></div>${list.slice(0,expanded?list.length:5).map((p,i)=>`<div class="leader-row"><span class="rank ${i<3?'top':''}">${String(i+1).padStart(2,'0')}</span><button class="leader-project" data-open="${esc(p.id)}">${thumbnail(p.kind)}<span><strong>${esc(p.title)}</strong><small>@${esc(p.author.handle)}${type==='all'?' · '+fmtDate(p.challengeDate||p.challengeId):''}</small></span></button>${likeButton(p)}</div>`).join('')||'<p class="empty-small">No entries yet.</p>'}</div>${list.length>5?`<button class="text-button" data-more="${type}">${expanded?'Show less':'See all '+list.length+' projects'} ${expanded?'↑':'↓'}</button>`:''}`}
function shell(title, body, extra=''){return `<div class="page"><div class="page-heading"><div><h1>${title}</h1>${extra}</div></div>${body}</div>`}
const failureMessage=(reason)=>({provider_rate_limited:'The provider temporarily refused the request.',provider_ambiguous:'The provider did not confirm a complete response.',provider_unavailable:'The AI provider was unavailable.',invalid_provider_response:'The AI returned an incomplete or invalid response.',invalid_output:'The generated result did not meet playable HTML requirements.',format_invalid:'The generated game passed safety screening but did not have valid HTML formatting.',unsafe_output:'The generated result did not pass safety checks.',storage_failure:'The result could not be securely saved.',generation_timeout:'Generation timed out.'})[reason]||'The result could not be verified.';
function today(){
  const c=state.challenge,a=state.attempt;
  if(releaseMode&&(!c||!generationReady&&!a))return `<div class="today-page is-idle">${agentRoom('idle','<h1 class="landing-wordmark"><span class="sr-only">ONE SHOT PROMPT</span><canvas class="pixel-wordmark" width="161" height="16" data-prompt-wordmark aria-hidden="true"></canvas><canvas width="24" height="24" data-prompt-mascot aria-hidden="true"></canvas></h1><button class="button primary room-start" data-retry>START PROMPT <span aria-hidden="true">▸▸</span></button><p class="daily-availability" role="status">'+(c?esc(c.title)+' · Creation is currently unavailable.':'Next daily challenge at midnight Central Time.')+'</p>')}</div>`;
  if(friendsBeta&&!c)return shell('Friends beta','<p>Play the reviewed starter games free. Sign in only if you want to vote. Prompt generation is limited to individually approved testers and may be turned off.</p><a class="button primary" href="#explore">Play starter games ▸</a>');
  if(privateTest&&!c)return shell('Private staging test','<p>Only the designated test account can access this temporary test. The public game remains in demo mode.</p>'+(!realAccount?'<button class="button primary" data-demo-signin>Sign in with Google ▸</button>':'<button class="button outline" data-retry>Refresh access</button>'));
  if(live&&!c)return shell('Daily prompt' ,'<p>No daily challenge is scheduled yet. Check back soon.</p><button class="button outline" data-retry>Refresh</button>');
  if(live&&a&&['failed','expired'].includes(a.status)&&!state.loading&&(!state.retrying||!a.retryable))return shell(a.retryable?'Generation interrupted':'Shot closed','<p>'+esc(failureMessage(a.failureReason))+'</p>'+(a.retryable&&generationReady?'<p>One retry is available for ten minutes with the exact same prompt, subject to shared free-tier capacity. Your original ranked shot is unchanged.</p><button class="button primary" data-retry-shot>Retry same prompt</button>':'<p>No additional ranked attempt is available today. Tomorrow has a new challenge.</p>')+'<button class="button outline" data-retry>Check status</button>');
  if(live&&!generationReady&&!a)return shell('Daily prompt','<p>Real generation is not enabled yet. No shot will be consumed.</p><a class="button primary" href="#explore">Play reviewed games ▸</a> <button class="button outline" data-retry>Refresh</button>');
  if(!state.started) return `<div class="today-page is-idle">${agentRoom('idle', '<h1 class="landing-wordmark"><span class="sr-only">ONE SHOT PROMPT</span><canvas class="pixel-wordmark" width="161" height="16" data-prompt-wordmark aria-hidden="true"></canvas><canvas width="24" height="24" data-prompt-mascot aria-hidden="true"></canvas></h1><button class="button primary room-start" data-start>START PROMPT <span aria-hidden="true">▸▸</span></button>')}</div>`;
  const challenge=`<section id="daily-prompt" class="challenge"><div class="challenge-meta"><span class="eyebrow"><span class="status-dot"></span> DAILY PROMPT #${String(c.number).padStart(3,'0')}</span><span class="countdown">RESET IN <span data-countdown>${clockText()}</span></span></div><h1>${esc(c.title)}</h1><p>${esc(c.description)}</p></section>`;
  const mode=state.loading||a?.status==='loading'?'loading':a?.status==='complete'?'complete':'compose';
  if(mode==='compose'||mode==='loading'){
    const floating=`<section class="floating-challenge" aria-label="Daily challenge"><h1>${esc(c.title)}</h1><p>${esc(c.description)}</p></section>`;
    const composer=mode==='compose'?`<form class="room-composer" id="prompt-form"><label class="sr-only" for="prompt">Write your one prompt (maximum ${c.promptLimit} characters)</label><textarea id="prompt" maxlength="${c.promptLimit}" rows="2" placeholder="Tell the AI what to build…" ${(privateTest||c.publicRelease)?(c.privateBeta?'aria-describedby="test-prompt-notice"':'readonly aria-describedby="test-prompt-notice"'):''}>${esc(state.prompt)}</textarea><button type="submit" class="room-send" aria-label="Send prompt" title="Send prompt" ${!state.prompt.trim()?'disabled':''}>➤</button></form>`:`<div class="room-processing" role="status">PROCESSING<span class="blink">_</span><div class="progress-track" role="progressbar" aria-label="Generating project"><div class="progress-fill"></div></div>${live&&!state.loading?'<button class="button outline small" data-retry>Check status</button>':''}</div>`;
    return `<div class="today-page is-active">${agentRoom(mode,floating+(mode==='compose'?'<div class="room-prompt-stack">'+((privateTest||c.publicRelease)?'<p id="test-prompt-notice" class="staging-test-notice">'+(state.retrying?'Use the exact original prompt for your one possible retry.':c.privateBeta?'Describe any appropriate game idea in your own words. No personal details, executable code or links. Groq receives your prompt; not your account details.':'Fixed sample only. Groq receives this non-personal prompt, not your account details.')+'<span class="prompt-counter" id="prompt-counter">'+state.prompt.length+' / '+c.promptLimit+'</span></p>':'')+composer+'</div>':composer))}</div>`;
  }
  let body;
  body=`<section class="workbench result-panel"><div class="result-header"><div><span class="eyebrow success">▰ INFERENCE COMPLETE</span><h2>YOUR PROJECT</h2><div class="result-metrics"><span>RUN: 01/01</span><span class="rarity">STATUS: COMPLETE</span></div></div><div class="row"><button class="button outline small" data-restart>↻ Restart</button><button class="button outline small" data-fullscreen>⛶ Fullscreen</button></div></div><iframe class="preview" title="Your project" sandbox="allow-scripts" allowfullscreen></iframe><p class="muted demo-note">${live?(privateTest?'Verified AI-generated result · Private staging test, not a public entry.':'Verified AI-generated result · Your preview is private until approved and published.'):'Demo result · A prebuilt interactive example, not an AI-generated response.'}</p><form id="metadata" class="metadata"><h3>Make it yours.</h3><label>Project title<input name="title" maxlength="60" placeholder="Give your project a name" required value="${esc(a.title)}" ${a.publishedId?'readonly':''}></label><label>Description<textarea name="description" maxlength="240" rows="2" placeholder="What did you make?" required ${a.publishedId?'readonly':''}>${esc(a.description)}</textarea></label><label>Tags <span class="muted">(optional, separated by commas)</span><input name="tags" placeholder="game, physics, fun" value="${esc(a.tags.join(', '))}" ${a.publishedId?'readonly':''}></label>${privateTest?'<button class="button primary" type="submit">Save private test draft ▸</button>':a.publishedId?`<div class="save-panel"><strong>${live?'Published publicly.':'Published in this browser.'}</strong><button type="button" class="button primary" data-share="${esc(a.publishedId)}">Share project ↗</button><button type="button" class="button outline" data-open="${esc(a.publishedId)}">View project</button></div>`:state.session&&a.claimed?`<button class="button primary" type="submit">${live?'Submit for review / publish ↗':'Publish project ↗'}</button>`:`<div class="save-panel"><div><strong>Save your creation.</strong><p>${live?'Sign in to claim your creation without losing your shot. You can submit it for review when ready.':'Claim your project and track its rank in your profile. This is a local demo result. Save it to a demo profile on this device; it cannot enter real competition rankings.'}</p></div><button class="button primary" type="submit">${live?'Save to account ↗':'Save to demo profile ↗'}</button><button type="button" class="text-button" data-not-now>Not now</button></div>`}</form></section>`;
  return `<div class="today-page is-active ${mode==='complete'?'has-result':''}">${agentRoom(mode, `<div class="terminal-zone active-zone">${challenge}${body}${releaseMode&&mode==='complete'?'<button class="button outline small" data-next-day '+(Date.now()<Date.parse(c.deadline)?'disabled':'')+'>Next daily challenge ▸</button><p class="muted">Save your guest game before moving on.</p>':''}</div>`)}</div>`;
}
// Explore is intentionally separate from the Today laboratory. The same data service
// powers the arcade, its voting controls, and the high-score board.
const arcadeMascot=(id,cls='')=>`<span class="arcade-mascot ${cls}" aria-hidden="true"><canvas width="32" height="32" data-agent="${id}"></canvas></span>`;
const cabinetColors={gravity:'#63d6ed',garden:'#80dca1',bounce:'#c5a0f6',orbit:'#75a4ff',sort:'#efb972',stars:'#e1a3df'};
function arcadeCabinet(p){
  return `<article class="arcade-cabinet" style="--cabinet:${cabinetColors[p.kind]||'#62e785'}">
    <div class="cabinet-marquee"><button class="cabinet-title" data-open="${esc(p.id)}">${esc(p.title)}</button><span class="cabinet-light" aria-hidden="true"></span></div>
    <div class="cabinet-bezel"><button class="cabinet-screen" data-open="${esc(p.id)}" aria-label="Play ${esc(p.title)}">${thumbnail(p.kind)}<span class="cabinet-play">▶ PLAY</span></button></div>
    <div class="cabinet-controls"><span class="arcade-joystick" aria-hidden="true"></span><span class="arcade-buttons" aria-hidden="true"><i></i><i></i></span>${likeButton(p)}</div>
    <div class="cabinet-info"><div class="cabinet-author">${avatar(p.author)}<span>@${esc(p.author.handle)}</span></div><p>${esc(p.description)}</p><div class="cabinet-meta"><span class="cabinet-plays" title="Plays">▶ ${p.plays.toLocaleString()}</span><div class="tags">${tagList(p.tags)}</div></div></div>
    <div class="cabinet-foot" aria-hidden="true"><span></span><span></span></div>
  </article>`;
}
function dailyPodium(list){
  const top=list.slice(0,3);
  if(!top.length)return '<p class="empty-small">No entries yet. Take today’s shot to be first!</p>';
  const order=top.length===3?[1,0,2]:top.length===2?[1,0]:[0];
  return `<div class="podium-stage" data-vote-zone="daily"><div class="stage-bulbs" aria-hidden="true"></div><div class="stage-agents">${arcadeMascot('claude','mascot-cheer')}${arcadeMascot('gemini','mascot-cheer delayed')}</div><div class="podium-grid" style="--podium-columns:${top.length}">${order.map(i=>{const p=top[i];return `<article class="podium-card podium-${i+1}"><div class="podium-medal" aria-label="Rank ${i+1}">${i===0?'★':'#'}${i+1}</div><button class="podium-screen" data-open="${esc(p.id)}" aria-label="Play ${esc(p.title)}">${thumbnail(p.kind)}<span class="podium-play">▶</span></button><button class="podium-title" data-open="${esc(p.id)}">${esc(p.title)}</button><span class="podium-author">@${esc(p.author.handle)}</span><div class="podium-vote">${likeButton(p)}</div><div class="podium-step" aria-hidden="true"><span>0${i+1}</span></div></article>`}).join('')}</div></div>
    ${list.length>3?`<div class="daily-runners" data-vote-zone="runners">${list.slice(3,state.showDaily?list.length:5).map((p,i)=>`<div class="runner-row"><span class="runner-rank">#${i+4}</span><button class="runner-title" data-open="${esc(p.id)}">${esc(p.title)} <small>@${esc(p.author.handle)}</small></button>${likeButton(p)}</div>`).join('')}</div>`:''}
    ${list.length>5?`<button class="text-button" data-more="daily">${state.showDaily?'Show less':'See all '+list.length+' projects'} ${state.showDaily?'↑':'↓'}</button>`:''}`;
}
function friendsExplore(){
  const rows=[...state.projects].sort((a,b)=>b.likes-a.likes||a.title.localeCompare(b.title));
  return `<div class="arcade-page"><header class="arcade-banner"><div class="arcade-brand"><h1>${releaseMode?'EXPLORE':'FRIENDS BETA'}</h1><p>Play reviewed creations and starter games. Vote for your favorites.</p></div></header><section class="workbench"><p>Anonymous play is free. Google sign-in is optional for likes and reports; your account email stays private in authentication, username is public, and votes are saved. Choose a made-up username, not your name or contact details. Only sign in if you are eligible and have any required guardian permission. ${releaseMode?'One shot per challenge; Daily creation is available to eligible US players, subject to shared free capacity.':'AI generation requires separate approval.'} <a href="privacy.html">Privacy and terms</a>.</p></section><section class="arcade-section"><div class="arcade-heading"><h2>${releaseMode?'REVIEWED GAMES':'REVIEWED STARTER GAMES'}</h2></div><div class="arcade-grid">${rows.map(arcadeCabinet).join('')||'<p>No starter games are available.</p>'}</div></section><section class="arcade-section"><div class="arcade-heading"><h2>★ ${releaseMode?'LEADERBOARD':'STARTER LEADERBOARD'}</h2></div><div class="leaderboard">${rows.map((p,i)=>`<div class="leader-row"><span class="rank">${i+1}</span><button class="leader-project" data-open="${esc(p.id)}"><strong>${esc(p.title)}</strong></button>${likeButton(p)}</div>`).join('')}</div><p class="muted">Real likes. Starter games are not ranked daily submissions. Reports can be reviewed or removed by the operator.</p></section></div>`;
}
function explore(){
  if(friendsBeta||releaseMode)return friendsExplore();
  const all=state.projects,daily=live?(state.dailyProjects||[]):rank(all.filter(p=>p.challengeId===state.challenge?.id)),allTime=live?(state.allTimeProjects||[]):rank(all);
  const tags=[...new Set(all.flatMap(p=>p.tags))].sort();
  let feed=all.filter(p=>state.tag==='all'||p.tags.includes(state.tag));
  feed.sort((a,b)=>state.sort==='recent'?a.age-b.age:b.trend-a.trend||b.likes-a.likes);
  return `<div class="arcade-page"><header class="arcade-banner"><div class="arcade-banner-agent left">${arcadeMascot('chatgpt','mascot-play')}<div class="mini-arcade" aria-hidden="true"><i></i><b>▶</b></div></div><div class="arcade-brand"><h1><span class="sr-only">EXPLORE.</span><canvas class="arcade-title-pixels" width="80" height="14" data-arcade-title="EXPLORE." aria-hidden="true"></canvas></h1><p>Play projects. Vote for your favorites.</p></div><div class="arcade-banner-agent right"><div class="mini-arcade pink" aria-hidden="true"><i></i><b>♥</b></div>${arcadeMascot('grok','mascot-play delayed')}</div></header>
    <section class="arcade-section daily-stage"><div class="arcade-heading"><h2><span class="trophy" aria-hidden="true">★</span> TODAY'S HIGH SCORES</h2><span class="arcade-clock"><span class="muted">RESET IN</span> <span data-countdown>${clockText()}</span></span></div>${dailyPodium(daily)}</section>
    <section class="arcade-section arcade-feed" data-vote-zone="feed"><div class="arcade-heading feed-top"><div class="arcade-feed-title">${arcadeMascot('deepseek','mascot-walk')}<h2>PROJECT ARCADE</h2><span class="arcade-count">${feed.length} projects</span></div><div class="sort-control" aria-label="Sort projects"><button class="${state.sort==='trending'?'active':''}" aria-pressed="${state.sort==='trending'}" data-sort="trending">↗ Trending</button><button class="${state.sort==='recent'?'active':''}" aria-pressed="${state.sort==='recent'}" data-sort="recent">Recent</button></div></div><div class="arcade-filters"><button class="filter ${state.tag==='all'?'active':''}" aria-pressed="${state.tag==='all'}" data-tag="all">All</button>${tags.map(t=>`<button class="filter ${state.tag===t?'active':''}" aria-pressed="${state.tag===t}" data-tag="${esc(t)}">${esc(t)}</button>`).join('')}</div><div class="arcade-grid">${feed.map(arcadeCabinet).join('')||'<p>No projects match this tag.</p>'}</div></section>
    <section class="arcade-section hall-of-fame" data-vote-zone="all"><div class="arcade-heading"><h2><span class="trophy" aria-hidden="true">♜</span> ALL-TIME HIGH SCORES</h2>${arcadeMascot('qwen','mascot-walk')}</div>${table(allTime,state.showAll,'all')}</section><p class="arcade-demo">${live?'Live arcade · Rankings from verified submissions.':'Demo arcade · Votes and projects are stored in this browser.'}</p></div>`;
}
// The profile is the player's corner of the same community arcade.
const profileBanner=()=>`<header class="arcade-banner profile-banner"><div class="arcade-banner-agent left">${arcadeMascot('claude','mascot-play')}<div class="mini-arcade" aria-hidden="true"><i></i><b>★</b></div></div><div class="arcade-brand"><h1><span class="sr-only">PROFILE.</span><canvas class="arcade-title-pixels" width="80" height="14" data-arcade-title="PROFILE." aria-hidden="true"></canvas></h1></div><div class="arcade-banner-agent right"><div class="mini-arcade pink" aria-hidden="true"><i></i><b>♥</b></div>${arcadeMascot('qwen','mascot-play delayed')}</div></header>`;
const terminalMascot=()=>`<canvas class="profile-terminal-mascot" width="24" height="24" data-prompt-mascot aria-hidden="true"></canvas>`;
function profileCabinet(q,draft=false){
  const color=cabinetColors[q.kind]||'#62e785',title=esc(q.title||'Untitled project');
  const stats=draft?`<span class="profile-draft-badge">UNRANKED</span>`:`<div class="profile-score-strip"><div><strong>${q.likes}</strong><small>LIKES</small></div><div><strong>#${q.dailyRank}</strong><small>DAILY</small></div><div><strong>#${q.allTimeRank}</strong><small>ALL-TIME</small></div></div>`;
  return `<article class="arcade-cabinet profile-cabinet" style="--cabinet:${color}"><div class="cabinet-marquee">${draft?`<h3 class="cabinet-title">${title}</h3>`:`<button class="cabinet-title" data-open="${esc(q.id)}">${title}</button>`}<span class="cabinet-light" aria-hidden="true"></span></div><div class="cabinet-bezel">${draft?`<div class="cabinet-screen">${thumbnail(q.kind)}<span class="cabinet-play">DRAFT</span></div>`:`<button class="cabinet-screen" data-open="${esc(q.id)}" aria-label="Play ${title}">${thumbnail(q.kind)}<span class="cabinet-play">▶ PLAY</span></button>`}</div><div class="profile-cabinet-controls">${stats}</div><div class="cabinet-info"><span class="profile-project-date">${fmtDate(q.challengeDate||q.challengeId)}${draft?(q.moderationStatus==='pending'?' · Awaiting moderation':' · Saved draft'):''}</span>${q.description?`<p>${esc(q.description)}</p>`:''}<div class="tags">${tagList(q.tags||[])}</div>${draft?(live&&q.moderationStatus==='approved'&&q.visibility==='private'?`<button class="button outline wide" data-publish-saved="${esc(q.id)}">Publish approved project ↗</button>`:'<a class="button outline wide" href="#today">Return to Today ↗</a>'):`<button class="button outline wide" data-share="${esc(q.id)}">Share ↗</button>`}</div><div class="cabinet-foot" aria-hidden="true"><span></span><span></span></div></article>`;
}
function accountEditButton(){
  return '<button type="button" class="account-edit-icon" data-edit-account aria-label="Edit account" title="Edit account"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true"><path d="m4 16-1 5 5-1L20 8l-4-4Z"/><path d="m14 6 4 4"/></svg></button>';
}
function usernameForm(first=false){
  const current=first?'':realAccount?.username||'';
  return `<form id="username-form" class="metadata" ${first?'':'data-account-editor'}><label for="username-input">Username</label><input id="username-input" name="username" type="text" minlength="3" maxlength="20" autocomplete="username" autocapitalize="none" spellcheck="false" required value="${esc(current)}" placeholder="your_username" aria-describedby="username-rules"><p class="muted" id="username-rules">${USERNAME_RULES}</p><p data-username-error role="alert"></p><button type="submit" class="button primary">${first?'Create username':'Save username'} ▸</button>${first?'':'<button type="button" class="button outline" data-close>Cancel</button>'}</form>`;
}
function usernameEditor(){
  return `<section class="workbench username-editor"><h2>CHOOSE YOUR USERNAME</h2><p>Pick the public name you’ll use in the arcade.</p>${usernameForm(true)}</section>`;
}
function openAccountEditor(){
  if(!realAccount||needsUsername(realAccount.username))return;
  terminalArcadePanel('EDIT ACCOUNT',`<div class="account-editor-intro"><p>Manage the public details of your arcade account.</p></div>${usernameForm()}`,'arcade-settings');
  dc.querySelector('#username-input')?.focus();
}
async function profile(){
  if(realAccount&&needsUsername(realAccount.username))return `<div class="arcade-page profile-page">${profileBanner()}${usernameEditor()}<button class="button outline small" data-real-signout>Sign out</button></div>`;
  if(realAccount&&!live)return `<div class="arcade-page profile-page">${profileBanner()}<section class="player-card"><div class="player-identity">${avatar({color:'#62e785',initials:'P'})}<div style="min-width:0;overflow-wrap:anywhere"><div class="account-name-row"><h2>${realAccount.username?'@'+esc(realAccount.username):'Your account'}</h2>${accountEditButton()}</div><p>Signed in with Google · Supabase account</p></div><button class="button outline small" data-real-signout>Sign out</button></div>${arcadeMascot('gemini','mascot-cheer player-card-agent')}</section><section class="arcade-section profile-collection"><div class="arcade-heading"><h2><span class="trophy" aria-hidden="true">★</span> YOUR PROJECTS</h2></div><div class="profile-empty-collection">${arcadeMascot('claude','mascot-play')}<div><h3>${realAccount.username?'Real project history is not connected yet.':'Your public profile is temporarily unavailable.'}</h3><p>Demo creations stay on this device and do not count toward your real account or leaderboard.</p></div><a class="button primary" href="#today">Play demo ▸</a></div></section></div>`;
  const p=await api.getProfile();
  if(!p)return `<div class="arcade-page profile-page">${profileBanner()}<section class="profile-lobby"><div class="profile-lobby-agent left">${arcadeMascot('deepseek','mascot-walk')}<span class="profile-lobby-pedestal" aria-hidden="true"></span></div><div class="profile-kiosk"><div class="profile-kiosk-marquee">PLAYER SELECT<span class="cabinet-light" aria-hidden="true"></span></div><div class="profile-kiosk-screen">${terminalMascot()}<h2>Ready, player?</h2><p>Save your creations and track your high scores.</p><button class="button primary wide" data-demo-signin>${realAuth?'Sign in with Google ▸':authStatus==='loading'?'Sign in ▸':'Sign in (demo) ▸'}</button><a class="text-button" href="#today">Play as a guest ↗</a></div><div class="profile-kiosk-base" aria-hidden="true"><span>♥</span><span>★</span><span>♜</span></div></div><div class="profile-lobby-agent right">${arcadeMascot('gemini','mascot-cheer delayed')}<span class="profile-lobby-pedestal" aria-hidden="true"></span></div></section></div>`;
  const likes=live?p.totalLikes:p.projects.reduce((sum,q)=>sum+q.likes,0);
  const best=live?p.bestRank:p.projects.length?Math.min(...p.projects.map(q=>q.dailyRank)):null;
  const entries=[...p.drafts.map(q=>profileCabinet(q,true)),...p.projects.map(q=>profileCabinet(q,live&&q.visibility!=='public'))];
  return `<div class="arcade-page profile-page">${profileBanner()}<section class="player-card"><div class="player-identity">${avatar(p.user)}<div><div class="account-name-row"><h2>@${esc(p.user.handle)}</h2>${realAccount?accountEditButton():''}</div><p>${live?'Google account':'Local demo account'}</p></div>${realAuth&&!live?'<button class="button outline small" data-demo-signin>Google sign-in</button>':''}<button class="button outline small" ${live?'data-real-signout':'data-signout'}>Sign out</button></div><div class="player-scoreboard"><div><span>PROJECTS</span><strong>${live?p.totalProjects:p.projects.length}</strong></div><div><span>TOTAL LIKES</span><strong>${likes}</strong></div><div><span>BEST DAILY RANK</span><strong>${best===null?'—':'#'+best}</strong></div></div>${arcadeMascot('gemini','mascot-cheer player-card-agent')}</section><section class="arcade-section profile-collection"><div class="arcade-heading"><h2><span class="trophy" aria-hidden="true">★</span> YOUR PROJECTS</h2>${arcadeMascot('chatgpt','mascot-walk')}</div>${entries.length?`<div class="arcade-grid profile-cabinet-grid">${entries.join('')}</div>`:`<div class="profile-empty-collection">${arcadeMascot('claude','mascot-play')}<div><h3>No projects yet.</h3><p>Take today's shot to start your collection.</p></div><a class="button primary" href="#today">Start prompt ▸</a></div>`}</section>${releaseMode&&realAccount?'<section class="workbench"><h2>Account and privacy</h2><p><a href="privacy.html">Read privacy policy</a></p><button class="button outline" data-request-removal>Delete account</button></section>':''}<p class="arcade-demo">${live?'Live profile · Verified projects and private drafts.':'Demo profile · Your projects are saved in this browser.'}</p></div>`;
}
async function moderation(){
  if(!live)return shell('Moderation unavailable','<p>The demo has no live moderation queue.</p>');
  if(!state.session)return shell('Moderator sign-in','<p>Sign in using an authorized moderator account.</p><button class="button primary" data-demo-signin>Sign in with Google</button>');
  try{
    const queue=await api.moderationQueue();
    const current=state.review;
    if(current?.review&&!queue.some(p=>p.id===current.review.projectId))state.review=null;
    const chosen=state.review;
    const cards=queue.map(p=>'<article class="workbench"><h3>'+esc(p.title)+'</h3><p>'+esc(p.description)+'</p><button class="button outline" data-review-project="'+esc(p.id)+'">Open verified preview</button></article>').join('');
    const preview=chosen?'<section class="workbench"><h2>Exact submission under review</h2><h3>'+esc(chosen.review.title)+'</h3><p>'+esc(chosen.review.description)+'</p><p>'+esc(chosen.review.tags.join(', '))+'</p><iframe class="preview" title="Moderator preview" sandbox="allow-scripts" referrerpolicy="no-referrer"></iframe><p>Approval permits the owner to publish; it does not publish automatically.</p><button class="button primary" data-review-decision="approved">Approve reviewed version</button> <button class="button outline" data-review-decision="rejected">Reject reviewed version</button></section>':'';
    return shell('Moderation queue','<p>Only pending submissions are shown. Review the title, description, tags, and isolated content before deciding.</p>'+preview+(cards||'<p>No projects awaiting review.</p>'));
  }catch(err){state.review=null;return shell('Moderation unavailable','<p>'+esc(err.status===403?'This account is not an active moderator.':err.message)+'</p>');}
}
async function detail(id){const p=await api.getProject(id);state.detailProject=p;if(!p)return shell('Project not found', '<p>This project is unavailable.</p><a href="#explore">Back to Explore</a>');return `<div class="page detail-page"><a class="back-link" href="#explore">← Back to Explore</a><div class="detail-heading"><div><h1>${esc(p.title)}</h1><div class="byline">${avatar(p.author)} @${esc(p.author.handle)} · ${p.starter?'Reviewed starter':fmtDate(p.challengeDate||p.challengeId)}</div></div>${likeButton(p)}</div><p>${esc(p.description)}</p><div class="tags">${tagList(p.tags)}</div><div class="detail-preview"><iframe class="preview" title="Play ${esc(p.title)}" sandbox="allow-scripts" allowfullscreen></iframe><div class="detail-actions"><span class="muted">${p.starter?'Reviewed starter game':p.plays+' plays'+(live?'':' · Demo project')}</span><button class="button outline small" data-restart>↻ Restart</button><button class="button outline small" data-fullscreen>⛶ Fullscreen</button><button class="button primary small" data-share="${esc(id)}">Share ↗</button>${live?`<button class="button outline small" data-report="${esc(p.id)}">Report</button>`: ''}</div></div><div class="below-today"><span>Think you can do better?</span><a href="#today">Try today's challenge ↗</a></div></div>`}
async function mountPreview(subject,publicProject=false){
  const iframe=app.querySelector('iframe');if(!iframe)return;
  iframe.referrerPolicy='no-referrer';
  if(!live){iframe.srcdoc=await demoApi.getHtml(subject.kind);return;}
  if(publicProject){
    if(subject.starter){iframe.srcdoc=api.starterPreview(subject.id);return;}
    const url=api.contentUrl(subject);
    if(!url){toast('Verified project preview is unavailable.');return;}
    iframe.src=url;
  }else iframe.srcdoc=await api.preview(state.challenge.id);
}
async function render(){
  if(realAccount&&needsUsername(realAccount.username)&&route().tab!=='profile'){location.hash='profile';return;}
  const myId=++state.renderId,r=route();
  try{
    state.session=await api.getSession();
    state.projects=await api.listProjects(live?{sort:state.sort,tag:state.tag==='all'?null:state.tag}:{});
    if(live&&!friendsBeta&&!releaseMode&&r.tab==='explore'){
      [state.dailyProjects,state.allTimeProjects]=await Promise.all([state.challenge?api.listProjects({sort:'daily',challengeId:state.challenge.id}):[],api.listProjects({sort:'all-time'})]);
    }
    state.attempt=state.challenge?await api.getAttempt(state.challenge.id):null;
    let html=privateTest&&!friendsBeta&&r.tab!=='profile'&&!state.challenge?today():r.id?await detail(r.id):r.tab==='explore'?explore():r.tab==='profile'?await profile():r.tab==='moderation'?await moderation():today();
    if(myId!==state.renderId)return;
    app.innerHTML=html;
    document.body.classList.toggle('room-page',r.tab==='today'&&!r.id);document.body.classList.toggle('arcade-mode',(r.tab==='explore'||r.tab==='profile')&&!r.id);document.body.classList.toggle('community-page',r.tab==='explore'||r.tab==='profile');
    paintAgents(app);paintArcadeTitles(app);animateRoom(app);
    document.querySelectorAll('[data-nav]').forEach(a=>{const active=a.dataset.nav===r.tab;a.classList.toggle('active',active);active?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current')});updateAccountButton();
    if(r.tab==='moderation'&&state.review&&app.querySelector('iframe'))app.querySelector('iframe').srcdoc=state.review.preview;
    else if(r.id&&state.detailProject)await mountPreview(state.detailProject,true);
    else if(r.tab==='today'&&state.started&&state.attempt?.status==='complete'&&!state.loading)await mountPreview(state.attempt);
  }catch(err){
    if(myId!==state.renderId)return;
    if(live){app.innerHTML=shell('Connection unavailable','<p>'+esc(err.message||'Real gameplay is not connected.')+'</p><button class="button outline" data-retry>Retry</button>');return;}
    throw err;
  }
}
function openModal(content,theme=''){const arcade=['arcade-auth','arcade-menu','arcade-settings'].includes(theme);dialog.classList.toggle('arcade-auth',arcade);dialog.classList.toggle('arcade-menu',theme==='arcade-menu');dialog.classList.toggle('arcade-settings',theme==='arcade-settings');if(arcade)dialog.setAttribute('aria-labelledby',theme==='arcade-auth'?'auth-title':'terminal-dialog-title');else dialog.removeAttribute('aria-labelledby');dc.innerHTML=content;paintAgents(dc);dialog.showModal()}
function closeModal(){if(dialog.open)dialog.close()}
dialog.addEventListener('cancel',e=>{if(dc.querySelector('[data-account-editor] button[type=submit]:disabled'))e.preventDefault();});
function eligibilitySelect(){
  refreshReleaseEligibility();
  if(eligibleBand(releaseEligibility))return '<p class="muted">Eligibility saved on this device. <a href="privacy.html" target="_blank" rel="noopener">Privacy policy</a></p>';
  return '<label for="release-eligibility">Before creating or signing in, choose the option that applies to you.</label><select id="release-eligibility" required><option value="">Choose</option><option value="under13">Under 13</option><option value="teen-with-guardian-permission">13–17, with parent or guardian permission</option><option value="teen-no-permission">13–17, without permission</option><option value="adult">18 or older</option><option value="unknown">Prefer not to say</option></select>';
}
function openDeleteConfirmation(){
  openModal('<button class="close" data-close aria-label="Close">×</button><h2>Permanently delete your account?</h2><p>This deletes your account, username, saved games, public projects and votes. Other users’ data and non-identifying abuse-prevention totals are preserved. Associated game files are removed by scheduled cleanup. This cannot be undone.</p><button class="button primary wide consent-submit" data-confirm-removal>Yes, permanently delete my account</button><button class="text-button wide" data-close>Cancel</button>');
}
function signIn(reason='header'){
  refreshReleaseEligibility();
  if(GAME_CONFIG.mode==='release'&&!realAccount&&releaseEligibility==='ineligible'){toast('Reviewed games are available without signing in.');return;}
  if(GAME_CONFIG.mode==='release'&&!realAccount&&!eligibleBand(releaseEligibility)){
    pendingSignInReason=reason;
    openModal('<button class="close" data-close aria-label="Close">×</button><h2>Before signing in</h2><p>Google sign-in is optional for playing. Read the <a href="privacy.html" target="_blank" rel="noopener">privacy policy</a>. Your email stays private.</p>'+eligibilitySelect()+'<button class="button primary wide consent-submit" data-release-signin>Continue to Google</button><button class="text-button wide" data-close>Play without an account</button>');
    return;
  }
  state.authReason=reason;
  const claim=reason==='claim';
  const google=Boolean(realAuth)&&(!claim||live);
  const buttons=google?`<div class="auth-continue" data-google-button>Loading Google Sign-In…</div><p class="auth-demo-note">${live?'Real account · Save, publish, and vote.':'Real account · Demo projects and votes remain local.'}</p>`:live?`<p>Account service is temporarily unavailable. Close and retry.</p>`:claim?`<button class="button primary wide auth-continue" data-confirm-demo>Continue with demo account ▸</button><p class="auth-demo-note">Demo only · This creation cannot be claimed by a real account yet.</p>`:`<p class="auth-demo-note">${authStatus==='loading'?'Account service is connecting. Try again shortly.':'Google sign-in is unavailable in this build.'}</p><button class="button outline wide auth-continue" data-confirm-demo>Continue with demo account ▸</button>`;
  openModal(`<div class="auth-marquee"><span>${claim?'SAVE GAME':'PLAYER LOGIN'}</span><button class="close" data-close aria-label="Close">×</button></div><div class="auth-bezel"><div class="auth-screen"><div class="auth-agents">${arcadeMascot('chatgpt','mascot-play')}${terminalMascot()}${arcadeMascot('claude','mascot-play delayed')}</div><h2 id="auth-title">${claim?'Save your creation':'Sign in to play'}</h2><p>${claim?(live?'Save your verified creation to your account.':'Save your demo project on this device.'):'Create or access your player account.'}</p>${friendsBeta?'<p class="auth-demo-note">Google account email is kept in authentication; public username and votes are saved. Do not use real names or personal details. Sign in only if you have permission.</p>':''}${buttons}<button class="text-button wide" data-close>Not now</button></div></div><div class="auth-base" aria-hidden="true"><div class="arcade-joystick"></div><div class="arcade-buttons"><i></i><i></i></div><span>●</span></div>`,'arcade-auth');
  if(google)void beginGoogleSignIn();
}
async function share(id){const p=await api.getProject(id);const url=new URL(location.href);url.hash='project/'+encodeURIComponent(id);if(p?.id.startsWith('local-')){toast('Local project links only work in this browser.');}try{if(navigator.share){await navigator.share({title:p.title,url:url.href});return}}catch(e){if(e.name==='AbortError')return}try{await navigator.clipboard.writeText(url.href);toast('Project link copied.')}catch{openModal(`<button class="close" data-close aria-label="Close">×</button><h2>Share project</h2><p>${p?.id.startsWith('local-')?'This link only works in the browser where it was made.':'Copy the project link.'}</p><input readonly value="${esc(url.href)}" onclick="this.select()"><button class="button outline wide" data-close>Done</button>`)}}
async function saveMetadata(form){const f=new FormData(form);return api.saveDraft(state.challenge.id,{title:String(f.get('title')),description:String(f.get('description')),tags:tagsFrom(String(f.get('tags')||''))})}
app.addEventListener('input',event=>{if(event.target.id==='prompt'){state.prompt=privateTest&&!state.challenge?.privateBeta?STAGING_TEST_PROMPT:event.target.value;event.target.closest('form').querySelector('button[type=submit]').disabled=!state.prompt.trim();const counter=app.querySelector('#prompt-counter');if(counter)counter.textContent=state.prompt.length+' / '+state.challenge.promptLimit;}});
document.addEventListener('submit',async e=>{if(!app.contains(e.target)&&!dc.contains(e.target))return;e.preventDefault();
 if(e.target.id==='username-form'){
   const form=e.target,error=form.querySelector('[data-username-error]'),button=form.querySelector('button[type=submit]'),accountId=realAccount?.id;
   if(!realAuth||!accountId)return;
   button.disabled=true;error.textContent='';
   const isEditor=form.hasAttribute('data-account-editor');
   const cancelButtons=isEditor?[...dc.querySelectorAll('[data-close]')]:[];cancelButtons.forEach(b=>b.disabled=true);
   try{
     const name=normalizeUsername(form.elements.username.value);
     const service=live?api:createLiveService({...GAME_CONFIG,auth:realAuth});
     const updated=await service.updateUsername(name);
     if(realAccount?.id!==accountId||updated?.id!==accountId||updated.username!==name)throw Error('Account changed. Please retry.');
     if(isEditor&&form.isConnected)closeModal();
     setAccount({id:accountId,username:name});toast('Username saved.');await render();
     if(isEditor)app.querySelector('[data-edit-account]')?.focus({preventScroll:true});
   }catch(err){if(form.isConnected){error.textContent=err.status===409?'That username is already taken. Choose another.':err.message;button.disabled=false;cancelButtons.forEach(b=>b.disabled=false);}}
   return;
 }
 if(e.target.id==='prompt-form'){if(privateTest&&!state.challenge?.privateBeta)state.prompt=STAGING_TEST_PROMPT;if(!state.prompt.trim())return;if(state.challenge?.privateBeta){try{validateBetaPrompt(state.prompt)}catch(err){toast(err.message);return;}}state.consent=null;if(state.challenge?.publicRelease){refreshReleaseEligibility();if(releaseEligibility==='ineligible'){toast('Reviewed games are available without creating.');return;}openModal('<button class="close" data-close aria-label="Close">×</button><h2>Ready to take your shot?</h2><p>Your prompt goes to Groq; your account details do not. Keep personal information out. Your game stays private until you submit it for review. <a href="privacy.html" target="_blank" rel="noopener">Privacy policy</a>.</p>'+eligibilitySelect()+'<button class="button primary wide consent-submit" data-confirm-generate>Confirm and send my shot</button><button class="text-button wide" data-close>Keep editing</button>');return;}openModal('<button class="close" data-close aria-label="Close">×</button><h2>Ready to take your shot?</h2><p>This uses your single attempt for today. '+(live?'Pinned model: '+esc(state.challenge.model||'the scheduled model')+' via '+esc(state.challenge.provider==='groq'?'Groq':'Hugging Face')+'. All players use the same settings today. Your prompt goes to the model provider; do not include personal information.':'The demo returns a prebuilt project.')+'</p><button class="button primary wide consent-submit" data-confirm-generate>'+(state.challenge?.privateBeta?'Confirm and send my shot':'Take my shot ↗')+'</button><button class="text-button wide" data-close>Keep editing</button>')}else if(e.target.id==='metadata'){try{state.attempt=await saveMetadata(e.target);if(privateTest){toast('Private test draft saved.');await render();return;}if(!state.session||!state.attempt.claimed){signIn('claim')}else{const result=await api.publish(state.challenge.id);toast(live?(result.visibility==='public'?'Project published.':result.moderationStatus==='rejected'?'This project needs changes before it can be approved.':'Saved privately for moderation review.'):'Project published in this browser.');await render()}}catch(err){toast(err.message)}}});
accountButton.addEventListener('click',()=>realAccount||(!realAuth&&state.session)?navigate('profile'):signIn());
document.addEventListener('click',async e=>{
 if(e.target.closest('[data-menu-nav]'))closeModal();
 const b=e.target.closest('button');if(!b)return;try{
  beep();
  if(b.hasAttribute('data-start')){if(!state.started){state.started=true;await render();if(matchMedia('(pointer: fine)').matches){document.querySelector('#prompt')?.focus({preventScroll:true})}else{app.focus({preventScroll:true})}}return}
  if(b.hasAttribute('data-menu')){openMenu();return}
  if(b.hasAttribute('data-settings')){closeModal();openSettings();return}
  if(b.hasAttribute('data-sound')||b.hasAttribute('data-setting-sound')){preferences.sound=!preferences.sound;savePreferences();if(preferences.sound)beep(620);if(b.hasAttribute('data-setting-sound')){b.textContent=preferences.sound?'ON':'OFF';b.setAttribute('aria-pressed',String(preferences.sound))}return}
  if(b.hasAttribute('data-reset-eligibility')){clearReleaseEligibility();toast('Saved eligibility cleared. You will be asked before the next creation.');return;}
  if(b.hasAttribute('data-setting-motion')){preferences.motion=!preferences.motion;savePreferences();b.textContent=preferences.motion?'ON':'OFF';b.setAttribute('aria-pressed',String(preferences.motion));return}

  if(b.hasAttribute('data-request-removal')){if(!realAccount)return;state.deleteAccountId=realAccount.id;openDeleteConfirmation();return;}
  if(b.hasAttribute('data-confirm-removal')){
    if(!realAccount||realAccount.id!==state.deleteAccountId){closeModal();toast('Account changed. Nothing was deleted.');return;}
    b.disabled=true;
    try{const result=await api.deleteAccount();if(!result?.deleted)throw Error('Deletion not confirmed.');try{await realAuth.signOut()}catch{}setAccount(null);clearReleaseEligibility();state.deleteAccountId=null;state.attempt=null;state.prompt='';state.started=false;closeModal();toast('Account deleted. Associated game files are queued for secure cleanup.');location.hash='today';await startGame();}
    catch(err){b.disabled=false;if(err.status===401||err.status===403){closeModal();toast('Confirm your Google sign-in again before deletion.');signIn('delete');}else toast(err.message);}
    return;
  }
  if(b.hasAttribute('data-release-signin')){const v=dc.querySelector('#release-eligibility')?.value;if(!v){toast('Choose the option that applies to you.');return;}rememberReleaseEligibility(v);if(!eligibleBand(v)){toast('Play reviewed games without an account.');closeModal();return;}closeModal();signIn(pendingSignInReason||'header');return;}
  if(b.hasAttribute('data-retry-shot')){if(!state.attempt?.retryable||!generationReady)return;state.retrying=true;state.started=true;await render();return;}
  if(b.hasAttribute('data-edit-account')){openAccountEditor();return;}
  if(b.hasAttribute('data-close'))closeModal();
  else if(b.hasAttribute('data-confirm-generate')){if(state.challenge?.publicRelease&&!eligibleBand(refreshReleaseEligibility())){const v=dc.querySelector('#release-eligibility')?.value;if(!v){toast('Choose the option that applies to you.');return;}rememberReleaseEligibility(v);if(!eligibleBand(v)){toast('You can play reviewed games without creating.');closeModal();return;}}closeModal();state.loading=true;await render();try{await api.generate({challengeId:state.challenge.id,prompt:state.prompt,consent:state.challenge.publicRelease?RELEASE_CONSENT:state.challenge.privateBeta?BETA_CONSENT:undefined,eligibility:state.challenge.publicRelease?releaseEligibility:undefined,retry:state.retrying});beep(780,.16);toast(live?'Your verified AI project is ready.':'Your demo project is ready.')}finally{state.loading=false;state.retrying=false;await render()}}
  else if(b.hasAttribute('data-next-day')){if(Date.now()<Date.parse(state.challenge?.deadline||0))return;await startGame({skipRecovery:true});}
  else if(b.hasAttribute('data-retry')){await startGame();}
  else if(b.hasAttribute('data-real-signout')){
    b.disabled=true;
    try{await realAuth.signOut();setAccount(null);toast('Signed out of Google account.');if(privateTest){state.challenge=null;state.attempt=null;state.started=false;await startGame();}else await render()}
    catch{b.disabled=false;toast('Could not sign out. Please try again.')}
  }
  else if(b.hasAttribute('data-confirm-demo')){if(live)throw Error('Demo sign-in is unavailable in live mode.');await api.signInDemo(state.challenge.id);closeModal();toast('Demo profile ready.');await render()}
  else if(b.hasAttribute('data-demo-signin'))signIn();
  else if(b.hasAttribute('data-signout')){await api.signOut();toast('Signed out of demo profile.');await render()}
  else if(b.hasAttribute('data-not-now')){await saveMetadata(b.closest('form'));toast(live?'Draft saved privately.':'Draft saved in this browser.')}
  else if(b.dataset.open){await api.recordPlay(b.dataset.open);navigate('project/'+encodeURIComponent(b.dataset.open));}
  else if(b.dataset.like){if((friendsBeta||releaseMode)&&!realAccount){signIn();return;}const scroll=window.scrollY,zone=b.closest('[data-vote-zone]')?.dataset.voteZone;await api.toggleLike(b.dataset.like);if(route().id){const p=await api.getProject(b.dataset.like);b.outerHTML=likeButton(p)}else{await render();window.scrollTo(0,scroll);(app.querySelector((zone?'[data-vote-zone="'+CSS.escape(zone)+'"] ':'')+'[data-like="'+CSS.escape(b.dataset.like)+'"]')||app.querySelector('[data-like="'+CSS.escape(b.dataset.like)+'"]'))?.focus({preventScroll:true});}}
  else if(b.dataset.sort){state.sort=b.dataset.sort;await render();app.querySelector('[data-sort="'+CSS.escape(state.sort)+'"]')?.focus({preventScroll:true})}
  else if(b.dataset.tag){state.tag=b.dataset.tag;await render();app.querySelector('[data-tag="'+CSS.escape(state.tag)+'"]')?.focus({preventScroll:true})}
  else if(b.dataset.more){if(b.dataset.more==='daily')state.showDaily=!state.showDaily;else state.showAll=!state.showAll;await render()}
  else if(b.dataset.reviewProject){state.review=await api.moderationPreview(b.dataset.reviewProject);await render();}
  else if(b.dataset.reviewDecision){
    if(!state.review||!['approved','rejected'].includes(b.dataset.reviewDecision))return;
    const title=state.review.review.title,status=b.dataset.reviewDecision;
    openModal('<button class="close" data-close aria-label="Close">×</button><h2>Confirm '+esc(status)+'</h2><p>Decide on the currently reviewed version of '+esc(title)+'.</p><button class="button primary wide" data-confirm-review="'+esc(status)+'">Confirm decision</button><button class="text-button wide" data-close>Cancel</button>');
  }
  else if(b.dataset.confirmReview){
    if(!state.review)return;
    try{await api.moderationDecision(state.review.review.projectId,b.dataset.confirmReview,state.review.review);toast('Moderation decision saved.');state.review=null;}
    catch(err){if(err.status!==409)throw err;toast('Submission changed. Reopen its preview before deciding.');state.review=null;}
    closeModal();await render();
  }
  else if(b.dataset.publishSaved){await api.publishSaved(b.dataset.publishSaved);toast('Project published.');await render();}
  else if(b.dataset.report){if(!state.session){signIn();return;}openModal('<button class="close" data-close aria-label="Close">×</button><h2>Report project</h2>'+((friendsBeta||releaseMode)&&b.dataset.report.startsWith('starter-')?'<label>Reason<select id="report-reason"><option value="broken">Game is broken</option><option value="inappropriate">Inappropriate content</option><option value="accessibility">Accessibility issue</option><option value="other">Other issue</option></select></label>':'<label>Reason<textarea id="report-reason" maxlength="500"></textarea></label>')+'<button class="button primary wide" data-confirm-report="'+esc(b.dataset.report)+'">Submit report</button>');}
  else if(b.dataset.confirmReport){const reason=dc.querySelector('#report-reason')?.value.trim();if(!reason){toast('Enter a reason.');return;}await api.report(b.dataset.confirmReport,reason);closeModal();toast('Report submitted for review.');}
  else if(b.dataset.share)await share(b.dataset.share);
  else if(b.hasAttribute('data-restart')){const frame=app.querySelector('iframe');if(frame.hasAttribute('src'))frame.src=frame.src;else frame.srcdoc=frame.srcdoc;}
  else if(b.hasAttribute('data-fullscreen')){const f=app.querySelector('iframe');if(f.requestFullscreen)await f.requestFullscreen();else toast('Fullscreen is unavailable on this device.')}
}catch(err){toast(err.message||'Something went wrong.')}});
window.addEventListener('resize',()=>{fitPromptWordmark(app);fitArcadeTitles(app)});
window.addEventListener('hashchange',()=>{closeModal();render().then(()=>{window.scrollTo(0,0);app.focus({preventScroll:true})})});
async function startGame({skipRecovery=false}={}){
  try{
    if(live){
      if(!realAuth)throw Error('Account service is not configured.');
      api=createLiveService({...GAME_CONFIG,auth:realAuth,friendsBeta,releaseMode});
      generationReady=(await api.readiness()).generationEnabled;
    }
    const previous=state.challenge?.id;state.challenge=await api.getChallenge({skipRecovery});
    if(previous&&previous!==state.challenge?.id){state.attempt=null;state.started=false;state.retrying=false;state.prompt='';}
    if(privateTest&&state.challenge?.privateBeta&&state.prompt===STAGING_TEST_PROMPT)state.prompt='';
    if(live&&state.challenge&&typeof state.challenge.generationEnabled==='boolean')generationReady=state.challenge.generationEnabled;
    if(state.challenge)await api.recoverAttempt(state.challenge.id);
    await render();
  }catch(err){app.innerHTML=shell('Game unavailable','<p>'+esc(err.message)+'</p><button class="button outline" data-retry>Retry</button>');}
}
if(live){document.querySelector('.site-footer span:last-child').textContent=releaseMode?'DAILY CHALLENGE':friendsBeta?'FRIENDS BETA':privateTest?'PRIVATE STAGING TEST':'LIVE STAGING';await initializeAuth();}
await startGame();
if(!live)void initializeAuth();
