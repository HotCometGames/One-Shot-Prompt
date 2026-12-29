// Only this safe account shape reaches UI code. Tokens and Google email/metadata
// remain inside the Supabase SDK. A stored session alone is not proof of identity.
export async function readVerifiedAccount(client) {
  const { data: sessionData, error: sessionError } = await client.auth.getSession();
  if (sessionError) throw sessionError;
  if (!sessionData.session) return null;
  const { data, error } = await client.auth.getUser();
  if (error) throw error;
  if (!data.user?.id) throw new Error('Account could not be verified.');
  const result = await client.from('profiles').select('id,username').eq('id',data.user.id).maybeSingle();
  // A failed profile lookup must not be confused with a failed authentication.
  return { id: data.user.id, username: result.error ? null : result.data?.username ?? null };
}

// Supabase callbacks run under the SDK auth lock; defer any further SDK calls.
export function observeVerifiedAccount(client, onChange, onError, schedule = fn => setTimeout(fn,0)) {
  let revision=0, active=true;
  const {data:{subscription}}=client.auth.onAuthStateChange((event, session)=>{
    const current=++revision;
    if (!session || event==='SIGNED_OUT') {
      if (active) onChange(null);
      return;
    }
    schedule(async ()=>{
      if (!active || current!==revision) return;
      try {
        const account=await readVerifiedAccount(client);
        if (active && current===revision) onChange(account);
      } catch {
        if (active && current===revision) onError();
      }
    });
  });
  return ()=>{active=false;revision++;subscription.unsubscribe();};
}

// A callback can only return to a route in this app, never to an external URL.
export function safeReturnHash(value) {
  return /^#(?:today|explore|profile|moderation)$/.test(value||'') ? value : '#profile';
}
