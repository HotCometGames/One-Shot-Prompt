// This helper is called only after the Worker has verified the user's bearer
// token via Supabase Auth. Decoding the now-verified token is NOT verification.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_AGE=300;
export async function deleteOwnAccount({data,user,token,db,bad,now=Date.now()}) {
  if(!data||data.confirm!==true||Object.keys(data).length!==1)bad(400,'Explicit account deletion confirmation is required.');
  if(typeof user!=='string'||!UUID.test(user))bad(401,'Sign in again.');
  let claims;
  try {
    const parts=token.split('.');
    if(parts.length!==3||parts[1].length>24000)throw Error('Invalid token');
    const payload=parts[1];
    claims=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(payload.replaceAll('-','+').replaceAll('_','/')+'='.repeat((4-payload.length%4)%4)),c=>c.charCodeAt(0))));
  }catch{bad(401,'Sign in again with Google before deleting your account.');}
  const t=Math.floor(now/1000);
  if(claims?.sub!==user||claims.role!=='authenticated'||claims.is_anonymous===true||!UUID.test(claims.session_id||'')||!Number.isInteger(claims.exp)||claims.exp<=t||!Array.isArray(claims.amr)||!claims.amr.some(a=>a?.method==='oauth'&&Number.isInteger(a.timestamp)&&a.timestamp<=t+10&&t-a.timestamp<=MAX_AGE))
    bad(401,'Sign in again with Google before deleting your account.');
  // Do not accept a client-selected account ID, email, storage key or session.
  // SQL verifies that this fresh session still exists and owns this user ID.
  const result=await db.rpc('delete_own_account',{p_user:user,p_session:claims.session_id});
  if(result?.deleted!==true)bad(409,'Account deletion could not be confirmed.');
  return {deleted:true,storageCleanup:'queued'};
}
