// Normalized IPv4 or IPv6 /64, hashed by Worker with a private HMAC.
// Never store or forward the raw address or normalized prefix.
export function networkPrefix(ip){
 if(typeof ip!=='string'||ip.length>64)throw Error('Network unavailable.');
 if(/^\d{1,3}(?:\.\d{1,3}){3}$/.test(ip)){
  const parts=ip.split('.').map(Number);
  if(parts.some(n=>n>255))throw Error('Network unavailable.');
  return 'v4:'+parts.join('.');
 }
 if(/^::ffff:\d{1,3}(?:\.\d{1,3}){3}$/i.test(ip))return networkPrefix(ip.slice(7));
 if(!/^[0-9a-f:]+$/i.test(ip)||ip.includes(':::'))throw Error('Network unavailable.');
 const [left,right,...extra]=ip.toLowerCase().split('::');
 if(extra.length)throw Error('Network unavailable.');
 const l=left?left.split(':'):[],r=right?right.split(':'):[];
 const parts=right!==undefined?[...l,...Array(8-l.length-r.length).fill('0'),...r]:l;
 if(parts.length!==8||parts.some(p=>! /^[0-9a-f]{1,4}$/.test(p)))throw Error('Network unavailable.');
 const norm=parts.map(p=>p.padStart(4,'0'));
 if(norm.slice(0,5).every(p=>p==='0000')&&norm[5]==='ffff')return networkPrefix([parseInt(norm[6].slice(0,2),16),parseInt(norm[6].slice(2),16),parseInt(norm[7].slice(0,2),16),parseInt(norm[7].slice(2),16)].join('.'));
 return 'v6:'+norm.slice(0,4).join(':');
}
