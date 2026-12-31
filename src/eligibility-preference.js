import {RELEASE_CONSENT,eligibleBand} from './release-consent.js';
export const ELIGIBILITY_KEY='one-shot-prompt:eligibility:v1';
export const ELIGIBILITY_TTL=30*24*60*60*1000;
const legacyKey='one-shot-release-eligibility';
function safely(fn,fallback=null){try{return fn()}catch{return fallback}}
export function resetEligibility(local,session){safely(()=>local.removeItem(ELIGIBILITY_KEY));safely(()=>session.removeItem(ELIGIBILITY_KEY));safely(()=>session.removeItem(legacyKey));}
export function rememberEligibility(value,local,session,now=Date.now()){
 resetEligibility(local,session);
 if(!eligibleBand(value)){safely(()=>session.setItem(legacyKey,'ineligible'));return 'ineligible';}
 const record=JSON.stringify({version:RELEASE_CONSENT,band:value,confirmedAt:now});
 safely(()=>local.setItem(ELIGIBILITY_KEY,record));safely(()=>session.setItem(ELIGIBILITY_KEY,record));return value;
}
function check(raw,now){const record=safely(()=>JSON.parse(raw));return record?.version===RELEASE_CONSENT&&eligibleBand(record.band)&&Number.isSafeInteger(record.confirmedAt)&&record.confirmedAt<=now&&now-record.confirmedAt<ELIGIBILITY_TTL?record.band:null;}
export function readEligibility(local,session,now=Date.now()){
 const legacy=safely(()=>session.getItem(legacyKey));
 if(legacy==='ineligible'){safely(()=>local.removeItem(ELIGIBILITY_KEY));return 'ineligible';}
 const a=safely(()=>local.getItem(ELIGIBILITY_KEY)),b=safely(()=>session.getItem(ELIGIBILITY_KEY));
 const val=check(a,now)||check(b,now);if(val)return val;
 if(a||b){resetEligibility(local,session);return null;}
 // A positive legacy session value was explicitly confirmed in this version
 // of the existing consent flow. Upgrade once; never infer eligibility from age.
 if(eligibleBand(legacy))return rememberEligibility(legacy,local,session,now);
 return null;
}
