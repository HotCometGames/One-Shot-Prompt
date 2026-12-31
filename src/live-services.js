import {starterId,starterHtml} from './starter-games.js';
import {normalizeUsername} from './username.js';
const TOKEN_KEY='one-shot-prompt:live-guest:v1';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const clamp=(n)=>Number.isFinite(Number(n))?Number(n):0;
const author=username=>({handle:String(username||'player'),initials:String(username||'P').slice(0,2).toUpperCase(),color:'#62e785'});
const datePart=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}/.test(v)?v.slice(0,10):null;
export function mapProject(row){
  return {...row,id:row.id,slug:row.slug,challengeId:row.challenge_id,title:row.title,description:row.description,tags:row.tags||[],kind:'gravity',author:author(row.username),liked:!!row.liked,likes:clamp(row.likes),plays:clamp(row.plays),trend:clamp(row.trend),age:Date.now()-Date.parse(row.published_at||row.created_at||new Date()),challengeDate:datePart(row.published_at||row.created_at),dailyRank:row.daily_rank??null,allTimeRank:row.all_time_rank??null,visibility:row.visibility||'public',moderationStatus:row.moderation_status||'approved',contentUrl:row.content_url};
}
function mapAttempt(row){
  if(!row)return null;
  return {...row,status:row.status==='completed'?'complete': ['reserved','generating'].includes(row.status)?'loading':row.status,title:row.title||'',description:row.description||'',tags:row.tags||[],kind:'gravity'};
}
function httpsOrigin(value){
  const url=new URL(value);
  if(url.protocol!=='https:'&&!(url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname)))throw Error('Live API must be HTTPS.');
  if(url.username||url.password||url.search||url.hash||url.pathname!=='/')throw Error('Live API must be an origin.');
  return url.origin;
}
const hfOrigin=value=>/^https:\/\/[a-z0-9-]+\.hf\.space$/i.test(value||'');
export async function runInference({spaceOrigin,ticket,prompt,fetcher=fetch}){
  if(!hfOrigin(spaceOrigin))throw Error('Inference service unavailable.');
  const start=await fetcher(spaceOrigin+'/gradio_api/call/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({data:[ticket,prompt]})});
  if(!start.ok)throw Error('Inference request could not start. Check your attempt status.');
  const {event_id}=await start.json();
  if(typeof event_id!=='string'||!/^[a-z0-9_-]{1,128}$/i.test(event_id))throw Error('Invalid inference response.');
  const stream=await fetcher(spaceOrigin+'/gradio_api/call/generate/'+encodeURIComponent(event_id),{headers:{Accept:'text/event-stream'}});
  if(!stream.ok||!stream.body)throw Error('Inference result could not be confirmed.');
  const reader=stream.body.getReader(), decoder=new TextDecoder();let buffer='';
  try{
    while(true){
      const {done,value}=await reader.read(); if(done)break;
      buffer+=decoder.decode(value,{stream:true}).replaceAll('\r\n','\n');
      if(buffer.length>16384)throw Error('Unexpected inference response.');
      let pos;while((pos=buffer.indexOf('\n\n'))>=0){
        const event=buffer.slice(0,pos);buffer=buffer.slice(pos+2);
        if(/^event:\s*complete\s*$/m.test(event))return;
        if(/^event:\s*error\s*$/m.test(event))throw Error('Inference failed. Check your attempt status.');
      }
    }
    throw Error('Inference result could not be confirmed.');
  }finally{await reader.cancel().catch(()=>{});}
}
const CSP="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; object-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'";
export const isolatedPreview=html=>'<meta http-equiv="Content-Security-Policy" content="'+CSP+'"><meta name="referrer" content="no-referrer">'+html;
export function createLiveService({apiUrl,contentOrigin,auth,friendsBeta=false,releaseMode=false,storage=globalThis.localStorage,fetcher=fetch,inference=runInference}){
  const origin=httpsOrigin(apiUrl), content=contentOrigin?httpsOrigin(contentOrigin):null;
  if(content===origin)throw Error('Content and application API origins must be separate.');
  let guest=null;
  try{guest=JSON.parse(storage.getItem(TOKEN_KEY)||'null')}catch{}
  const guestToken=()=>guest&&Date.parse(guest.expiresAt)>Date.now()?guest.token:null;
  function remember(value){guest=value;try{value?storage.setItem(TOKEN_KEY,JSON.stringify(value)):storage.removeItem(TOKEN_KEY)}catch{}}
  async function call(path,{method='GET',data,token=true,guestAuth=true}={}){
    const access=token?await auth.accessToken():null;
    const g=guestAuth?guestToken():null;
    const r=await fetcher(origin+path,{method,headers:{Accept:'application/json',...(access?{Authorization:'Bearer '+access}:{}),...(g?{'X-Guest-Token':g}:{}),...(data===undefined?{}:{'Content-Type':'application/json'})},...(data===undefined?{}:{body:JSON.stringify(data)})});
    const body=await r.json().catch(()=>null);
    if(!r.ok){const error=new Error(body?.error||'Game service unavailable.');error.status=r.status;throw error;}
    return body;
  }
  async function ensureIdentity(consent,eligibility){
    if(await auth.accessToken()||guestToken())return;
    remember(await call('/guest',{method:'POST',data:releaseMode?{consent,eligibility}:{},token:false,guestAuth:false}));
  }
  const query=(path,params)=>path+'?'+new URLSearchParams(Object.entries(params).filter(([,v])=>v!=null));
  const starterCards=async()=> (await call('/beta/starters',{guestAuth:false})).filter(p=>starterId(p.id)).map(p=>({id:p.id,slug:p.id,starter:true,title:p.title,description:p.description,author:author('OneShotPrompt'),tags:['starter','reviewed'],kind:p.id==='starter-memory'?'sort':p.id==='starter-maze'?'gravity':'stars',likes:clamp(p.likes),liked:!!p.liked,plays:0,trend:clamp(p.likes),age:0}));
  return {
    mode:'live',
    async updateUsername(value){if(!await auth.accessToken())throw Error('Sign in to edit your username.');return call('/profile/username',{method:'POST',data:{username:normalizeUsername(value)},guestAuth:false});},
    async deleteAccount(){if(!await auth.accessToken())throw Error('Sign in first.');const result=await call('/account/delete',{method:'POST',data:{confirm:true},guestAuth:false});if(result?.deleted){remember(null);try{storage.removeItem('one-shot-prompt:last-release')}catch{}}return result;},
    async requestRemoval(){if(!await auth.accessToken())throw Error('Sign in first.');return call('/release/removal-request',{method:'POST',data:{confirm:true},guestAuth:false});},
    async readiness(){return call('/health',{token:false,guestAuth:false});},
    async getChallenge({skipRecovery=false}={}){
      const c=await call('/challenge',{guestAuth:false});
      if(releaseMode&&!skipRecovery){
        try{const previous=JSON.parse(storage.getItem('one-shot-prompt:last-release')||'null');
          if(previous?.publicRelease&&UUID.test(previous.id)&&previous.id!==c?.id&&(guestToken()||await auth.accessToken())){
            const attempt=await this.getAttempt(previous.id);
            if(attempt?.status==='complete'&&!attempt.publishedId)return {...previous,generationEnabled:false,recovery:true};
          }
        }catch{/* no recoverable result */}
      }
      if(c){const mapped={...c,deadline:c.endsAt,date:datePart(c.startsAt)};if(releaseMode&&c.publicRelease)try{storage.setItem('one-shot-prompt:last-release',JSON.stringify(mapped))}catch{}return mapped;}
      if(skipRecovery)try{storage.removeItem('one-shot-prompt:last-release')}catch{}
      return null;
    },
    async getSession(){if(!await auth.accessToken())return null;const s=await call('/session');return s?{id:s.id,...author(s.username)}:null;},
    async getAttempt(id){if(!id||!await auth.accessToken()&&!guestToken())return null;return mapAttempt(await call(query('/attempt',{challengeId:id})));},
    async recoverAttempt(id){return this.getAttempt(id);},
    async generate({challengeId,prompt,consent,eligibility,retry=false}){
      await ensureIdentity(consent,eligibility);
      const generation=await call('/generate',{method:'POST',data:{challengeId,prompt,...(retry?{retry:true}:{}),...(consent?{consent}:{}),...(eligibility?{eligibility}:{})}});
      let problem;
      if(generation.provider==='huggingface'){try{await inference({ticket:generation.ticket,spaceOrigin:generation.spaceOrigin,prompt,fetcher})}catch(err){problem=err;}}
      else if(generation.provider!=='groq')throw Error('Unknown generation provider. No fallback was attempted.');
      const attempt=await this.getAttempt(challengeId);
      if(attempt?.status==='complete')return attempt;
      if(problem)throw problem;
      throw Error(attempt?.status==='failed'?'The model did not produce a valid result.':'Generation is still being confirmed. Refresh to check status.');
    },
    async saveDraft(challengeId,metadata){return mapAttempt(await call('/draft',{method:'POST',data:{challengeId,...metadata}}));},
    async claim(challengeId){
      if(!guestToken())return null;
      const result=await call('/claim',{method:'POST',data:{challengeId}});
      if(result.status==='claimed')remember(null);
      return result;
    },
    async publish(challengeId){
      const project=await call('/project/save',{method:'POST',data:{challengeId}});
      // A reviewer must approve first. No public visibility or sharing is promised yet.
      if(project.moderationStatus!=='approved')return project;
      return call('/project/publish',{method:'POST',data:{projectId:project.id}});
    },
    async moderationQueue(){return call('/moderation/queue');},
    async moderationPreview(projectId){const out=await call(query('/moderation/preview',{projectId}));return {review:out.review,preview:isolatedPreview(out.html)};},
    async moderationDecision(projectId,status,review){return call('/moderation/decision',{method:'POST',data:{projectId,status,review}});},
    async publishSaved(projectId){return call('/project/publish',{method:'POST',data:{projectId}});},
    async report(id,reason){if((friendsBeta||releaseMode)&&starterId(id))return call('/beta/report',{method:'POST',data:{id,reason}});return call('/report',{method:'POST',data:{projectId:id,reason}});},
    async listProjects({sort='trending',tag=null,challengeId=null}={}){if(friendsBeta)return starterCards();const projects=(await call(query('/projects',{sort,tag,challengeId,limit:50}))).map(mapProject);if(releaseMode&&!challengeId)return [...projects,...await starterCards()];return projects;},
    async getProject(id){
      if(friendsBeta||(releaseMode&&starterId(id)))return (await starterCards()).find(p=>p.id===id)||null;
      try{return mapProject(await call(query('/project',{id})));}catch(err){if(err.status===404)return null;throw err;}
    },
    async toggleLike(id){
      if(!await auth.accessToken())throw Error('Sign in to vote.');
      const project=await this.getProject(id);if((friendsBeta||releaseMode)&&project?.starter)return (await call('/beta/vote',{method:'POST',data:{id,liked:!project.liked}})).liked;if(!project||!UUID.test(project.id))throw Error('Project unavailable.');
      return (await call('/vote',{method:'POST',data:{projectId:project.id,liked:!project.liked}})).liked;
    },
    async recordPlay(id){
      if((friendsBeta||releaseMode)&&starterId(id))return;
      if(releaseMode&&!await auth.accessToken())return;
      const project=await this.getProject(id);if(!project)return;
      try{await ensureIdentity();await call('/play',{method:'POST',data:{projectId:project.id}});}catch{/* play count cannot block the game */}
    },
    async getProfile(){
      if(!await auth.accessToken())return null;
      const profile=await call('/profile');if(!profile)return null;
      const own=author(profile.user?.username);
      return {user:{id:profile.user.id,...own},projects:(profile.projects||[]).map(p=>({...mapProject(p),author:own})),drafts:(profile.drafts||[]).map(p=>({...mapProject(p),author:own})),totalLikes:clamp(profile.total_likes),totalProjects:clamp(profile.total_projects),bestRank:profile.best_daily_rank};
    },
    starterPreview(id){const html=starterHtml(id);return html?isolatedPreview(html):null;},
    async preview(challengeId){const {html}=await call(query('/attempt/preview',{challengeId}));return isolatedPreview(html);},
    contentUrl(project){if(!content||!project?.contentUrl)return null;const u=new URL(project.contentUrl);return u.origin===content&&u.pathname==='/html/'+project.slug&&!u.search&&!u.hash?u.href:null;},
  };
}
