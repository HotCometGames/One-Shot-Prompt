// Google Identity Services issues the ID token directly, avoiding the
// OAuth authorization-code exchange and its client's secret.
let scriptPromise;
export async function makeNonce(cryptoImpl=globalThis.crypto){
  const raw=Array.from(cryptoImpl.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
  const hashed=Array.from(new Uint8Array(await cryptoImpl.subtle.digest('SHA-256',new TextEncoder().encode(raw))),b=>b.toString(16).padStart(2,'0')).join('');
  return {raw,hashed};
}
export function loadGoogle(){
  if(globalThis.google?.accounts?.id)return Promise.resolve(globalThis.google.accounts.id);
  return scriptPromise??=(new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='https://accounts.google.com/gsi/client';script.async=true;
    script.onload=()=>globalThis.google?.accounts?.id?resolve(globalThis.google.accounts.id):reject(new Error('Google Sign-In unavailable.'));
    script.onerror=()=>reject(new Error('Could not load Google Sign-In.'));
    document.head.append(script);
  })).catch(err=>{scriptPromise=null;throw err});
}
export async function mountGoogleButton({container,clientId,auth,onSuccess,onError,active=()=>container.isConnected,load=loadGoogle}){
  if(!/^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(clientId))throw new Error('Google client ID is not configured.');
  const [{raw,hashed},gsi]=await Promise.all([makeNonce(),load()]);
  if(!active())return;
  let used=false;
  gsi.initialize({
    client_id:clientId, nonce:hashed, ux_mode:'popup', auto_select:false,
    use_fedcm_for_button:true,
    callback:async({credential}={})=>{
      if(!active()||used)return;
      used=true;
      try{
        if(typeof credential!=='string'||!credential)throw new Error('Google did not return a credential.');
        await auth.signInWithGoogleIdToken(credential,raw);
        if(active())await onSuccess();
      }catch(err){if(active())onError(err);}
    }
  });
  container.replaceChildren();
  gsi.renderButton(container,{type:'standard',theme:'filled_black',size:'large',shape:'pill',text:'continue_with',width:Math.min(300,Math.max(200,container.clientWidth||260))});
}
