import { authors, dailyChallenge, demoProjects } from './demo-data.js';
import { projectHtml } from './projects.js';
const KEY = 'one-shot-prompt:v1';
const empty = () => ({session:null, attempts:{}, projects:[], votes:{}, plays:{}});
const delay = ms => new Promise(resolve=>setTimeout(resolve,ms));
export const rank = (projects) => [...projects].sort((a,b)=>b.likes-a.likes || b.plays-a.plays || a.id.localeCompare(b.id));
export const tagsFrom = raw => [...new Set(raw.split(',').map(t=>t.trim().toLowerCase().replace(/[^a-z0-9 -]/g,'').slice(0,24)).filter(Boolean))].slice(0,5);
export function createMockService(storage, clock=()=>new Date(), wait=delay) {
  let memory = empty();
  const read = () => {try {const raw=storage.getItem(KEY);return raw?{...empty(),...JSON.parse(raw)}:memory}catch{return memory}};
  const write = data => {memory=data;try{storage.setItem(KEY,JSON.stringify(data))}catch{/* in-memory fallback */}};
  const projects = () => {const data=read();return [...demoProjects(clock()),...data.projects.filter(p=>p.published)].map(p=>({...p,author:authors[p.authorId]||authors.local,liked:!!data.votes[p.id],likes:p.likes+(data.votes[p.id]?1:0),plays:p.plays+(data.plays[p.id]||0)}))};
  return {
    mode:'demo',
    // This is the interface the UI imports. Production can implement the same
    // async methods with authenticated HTTP, server-issued tickets and a model adapter.
    async getChallenge(){return dailyChallenge(clock())},
    async getSession(){return read().session},
    async getAttempt(id){return read().attempts[id]||null},
    async generate({challengeId,prompt}){
      const challenge=dailyChallenge(clock());let data=read();
      if(challengeId!==challenge.id)throw Error('This challenge has closed.');
      if(!prompt.trim()||prompt.length>challenge.promptLimit)throw Error('Enter a valid prompt.');
      if(data.attempts[challengeId])throw Error('You already used your shot today.');
      data.attempts[challengeId]={id:'attempt-'+challengeId,challengeId,prompt,status:'loading'};write(data);
      await wait(1050);
      data=read();const attempt=data.attempts[challengeId];
      attempt.status='complete';attempt.kind='gravity';attempt.title='';attempt.description='';attempt.tags=[];attempt.claimed=!!data.session;
      write(data);return attempt;
    },
    async saveDraft(challengeId, metadata){
      const data=read(), attempt=data.attempts[challengeId];
      if(!attempt||attempt.status!=='complete')throw Error('No completed result.');
      attempt.title=metadata.title.trim().slice(0,60);attempt.description=metadata.description.trim().slice(0,240);
      attempt.tags=tagsFrom(metadata.tags.join(','));write(data);return attempt;
    },
    async signInDemo(challengeId){
      const data=read();data.session={id:'local',...authors.local};
      if(data.attempts[challengeId]?.status==='complete')data.attempts[challengeId].claimed=true;
      write(data);return data.session;
    },
    async signOut(){const data=read();data.session=null;write(data)},
    async publish(challengeId){
      const data=read(), a=data.attempts[challengeId];
      if(!data.session||!a?.claimed||a.status!=='complete')throw Error('Claim the result with the demo account first.');
      if(!a.title||!a.description)throw Error('Add a title and description first.');
      const existing=data.projects.find(p=>p.challengeId===challengeId&&p.authorId==='local');
      if(existing)return existing;
      const p={id:'local-'+challengeId,challengeId,title:a.title,description:a.description,tags:a.tags,kind:a.kind,authorId:'local',likes:0,plays:0,trend:0,age:0,published:true};
      data.projects.push(p);a.publishedId=p.id;write(data);return p;
    },
    async listProjects(){return projects()},
    async getProject(id){return projects().find(p=>p.id===id)||null},
    async toggleLike(id){if(!projects().some(p=>p.id===id))throw Error('Unknown project');const d=read();d.votes[id]=!d.votes[id];write(d);return !!d.votes[id]},
    async recordPlay(id){if(!projects().some(p=>p.id===id))return;const d=read();d.plays[id]=(d.plays[id]||0)+1;write(d)},
    async getProfile(){const d=read();if(!d.session)return null;const all=projects(),mine=all.filter(p=>p.authorId==='local');return {user:d.session,projects:mine.map(p=>({...p,dailyRank:rank(all.filter(q=>q.challengeId===p.challengeId)).findIndex(q=>q.id===p.id)+1,allTimeRank:rank(all).findIndex(q=>q.id===p.id)+1})),drafts:Object.values(d.attempts).filter(a=>a.status==='complete'&&a.claimed&&!a.publishedId)}},
    async getHtml(kind){return projectHtml[kind]||projectHtml.gravity},
    async recoverAttempt(challengeId){const d=read();const a=d.attempts[challengeId];if(a?.status==='loading'){a.status='complete';a.kind='gravity';a.title='';a.description='';a.tags=[];a.claimed=!!d.session;write(d)}return a||null}
  };
}
export const api = createMockService(globalThis.localStorage);
