import { createClient } from '@supabase/supabase-js';
import { readVerifiedAccount, observeVerifiedAccount } from './auth-account.js';

/**
 * One Shot Prompt public-data and Auth client. All sensitive writes (votes,
 * attempts, guest claims, publishing) must go through the trusted Worker.
 * No demo state or fake public rankings are returned from this module.
 */
export function createGameSupabase({ url, publishableKey, fetch, browser = typeof window !== 'undefined' }) {
  const endpoint = new URL(url);
  if (endpoint.protocol !== 'https:' && !(endpoint.protocol === 'http:' && ['localhost','127.0.0.1'].includes(endpoint.hostname))) {
    throw new Error('Supabase URL must be HTTPS (except local development).');
  }
  if (typeof publishableKey !== 'string' || !publishableKey.startsWith('sb_publishable_')) {
    throw new Error('Expected a Supabase publishable key. Never pass a secret key to the frontend.');
  }
  const client = createClient(endpoint.origin, publishableKey, {
    auth: {
      flowType: 'pkce',
      persistSession: browser,
      autoRefreshToken: browser,
      detectSessionInUrl: browser
    },
    ...(fetch ? { global: { fetch } } : {})
  });

  return {
    async checkConnection(table = 'challenges', column = 'id') {
      // An absent/unexposed table is different from a failed connection.
      // Never insert data as a connection check.
      const { data, error, status } = await client.from(table).select(column).limit(1);
      if (error) {
        return {
          reachable: status > 0,
          readable: false,
          status,
          code: error.code,
          message: error.message
        };
      }
      return { reachable: true, readable: true, status, rows: data };
    },
    async getChallenge(now = new Date()) {
      const timestamp = now.toISOString();
      const { data, error } = await client.from('challenges')
        .select('id,challenge_number,title,description,starts_at,ends_at,voting_ends_at,model_configs(max_input_characters)')
        .eq('status','scheduled').lte('starts_at',timestamp).gt('ends_at',timestamp)
        .order('starts_at',{ascending:false}).limit(1).maybeSingle();
      if (error) throw error;
      if (!data) return null;
      return {id:data.id,number:data.challenge_number,title:data.title,description:data.description,
        startsAt:data.starts_at,endsAt:data.ends_at,votingEndsAt:data.voting_ends_at,
        promptLimit:data.model_configs?.max_input_characters};
    },
    async getSession() {
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      return data.session;
    },
    async getVerifiedAccount() { return readVerifiedAccount(client); },
    observeAccount(onChange,onError) { return observeVerifiedAccount(client,onChange,onError); },
    // The trusted Worker still verifies the JWT before processing writes.
    async accessToken() {
      const {data,error}=await client.auth.getSession();
      if(error)throw error;
      return data.session?.access_token ?? null;
    },
    async signInWithGoogle(redirectTo) {
      if (!browser) throw new Error('Google sign-in must begin in a browser.');
      const callback = new URL(redirectTo ?? window.location.href);
      if(callback.origin!==window.location.origin) throw new Error('OAuth redirect must stay on the app origin.');
      callback.hash=''; callback.search='';
      const {data,error}=await client.auth.signInWithOAuth({provider:'google',options:{redirectTo:callback.href,scopes:'openid'}});
      if(error)throw error;
      return data;
    },
    async signInWithGoogleIdToken(token, nonce) {
      if (!browser) throw new Error('Google sign-in must begin in a browser.');
      if(typeof token!=='string'||!token||typeof nonce!=='string'||nonce.length<32)throw new Error('Invalid Google credential.');
      const {data,error}=await client.auth.signInWithIdToken({provider:'google',token,nonce});
      if(error)throw error;
      return data;
    },
    async signOut() {
      const {error}=await client.auth.signOut();
      if(error)throw error;
    }
  };
}
