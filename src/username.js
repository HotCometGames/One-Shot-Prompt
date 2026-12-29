// Public validation only. The service RPC also enforces the same rules.
export const USERNAME_RULES='3–20 letters, numbers, or underscores. Usernames are case-insensitive.';
const reserved=/^(?:admin(?:istrator)?|moderator|mod|support|staff|official|system|root|help|comet|hotcometgames|oneshotprompt)(?:_|\d|$)/;
export function normalizeUsername(value){
  if(typeof value!=='string')throw Error(USERNAME_RULES);
  const username=value.trim();
  if(!/^[A-Za-z0-9_]{3,20}$/.test(username))throw Error(USERNAME_RULES);
  const canonical=username.toLowerCase(),compact=canonical.replaceAll('_','');
  if(reserved.test(canonical)||/^(?:admin(?:istrator)?|moderator|mod|support|staff|official|system|root|help|comet|hotcometgames|oneshotprompt)\d*$/.test(compact))
    throw Error('That username is reserved. Choose another.');
  return canonical;
}
export function needsUsername(value){
  try{normalizeUsername(value);return false;}catch{return true;}
}
