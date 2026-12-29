// Trusted, authenticated callbacks from the Gradio Space. Only a Worker-issued
// ticket can consume an attempt; the provider cannot change the daily settings.
const enc=new TextEncoder();
const hex=buffer=>Array.from(new Uint8Array(buffer),b=>b.toString(16).padStart(2,'0')).join('');
export const digest=async s=>hex(await crypto.subtle.digest('SHA-256',typeof s==='string'?enc.encode(s):s));
const to64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const from64=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')+'='.repeat((4-s.length%4)%4)),x=>x.charCodeAt(0));
const signed=async (value,secret)=>crypto.subtle.sign('HMAC',await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']),enc.encode('inference-v1:'+value));
export const dailyCap=env=>/^(?:[1-9][0-9]{0,2}|1000)$/.test(String(env.DAILY_GENERATION_LIMIT||''))?Number(env.DAILY_GENERATION_LIMIT):0;
export const baseGenerationReady=env=>dailyCap(env)>0&&env.GENERATION_ENABLED==='true' && (env.HTML_DB!==undefined?typeof env.HTML_DB?.prepare==='function':!!env.HTML_BUCKET) && !!env.API_RATE_LIMITER && !!env.SUPABASE_URL && !!(env.SUPABASE_SECRET_KEY||env.SUPABASE_SERVICE_ROLE_KEY) && !!(env.SUPABASE_PUBLISHABLE_KEY||env.SUPABASE_ANON_KEY) && typeof env.GUEST_SIGNING_SECRET==='string' && env.GUEST_SIGNING_SECRET.length>=32;
export const enabled=env=>baseGenerationReady(env) && typeof env.INFERENCE_CALLBACK_SECRET==='string' && env.INFERENCE_CALLBACK_SECRET.length>=32 && /^https:\/\/[a-z0-9-]+\.hf\.space$/i.test(env.HF_SPACE_ORIGIN||'');
export async function issueTicket(attemptId,promptHash,secret){
  const value=to64(enc.encode(JSON.stringify({attemptId,promptHash,expires:Date.now()+15*60*1000})));
  return value+'.'+to64(await signed(value,secret));
}
export async function readTicket(ticket,secret){
  if(typeof ticket!=='string'||ticket.length>1024||!/^[-_a-z0-9]+\.[-_a-z0-9]+$/i.test(ticket))throw Error('Invalid generation ticket.');
  const [value,signature]=ticket.split('.');
  const key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
  if(!await crypto.subtle.verify('HMAC',key,from64(signature),enc.encode('inference-v1:'+value)))throw Error('Invalid generation ticket.');
  const data=JSON.parse(new TextDecoder().decode(from64(value)));
  if(!Number.isFinite(data.expires)||data.expires<=Date.now())throw Error('Generation ticket expired.');
  return data;
}
export async function authorizedProvider(request,secret){
  const supplied=request.headers.get('Authorization')||'';
  if(!secret||secret.length<32||supplied.length>512)return false;
  const expected=await digest('Bearer '+secret), actual=await digest(supplied);
  let diff=0;for(let i=0;i<expected.length;i++)diff|=expected.charCodeAt(i)^actual.charCodeAt(i);
  return diff===0;
}
export function verifyHtml(html,max){
  if(typeof html!=='string'||!/^\s*(?:<!doctype html>\s*)?<html(?:\s|>)/i.test(html)||!/<\/html>\s*$/i.test(html))throw Error('Incomplete HTML.');
  const bytes=enc.encode(html);
  if(bytes.length>Math.min(max,32768)||bytes.length<1)throw Error('HTML exceeds allowed size.');
  return bytes;
}
export const PREVIEW_CSP="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; object-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'";
