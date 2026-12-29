import { createGameSupabase } from '../src/supabase-client.js';
const url=process.env.SUPABASE_URL, publishableKey=process.env.SUPABASE_PUBLISHABLE_KEY;
if(!url||!publishableKey) {
  console.error('Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in .env.local (see .env.example).');
  process.exit(1);
}
const table=process.argv[2]??'challenges', column=process.argv[3]??'id';
if(!/^[a-z][a-z0-9_]*$/.test(table)||!/^[a-z][a-z0-9_]*$/.test(column)) {
  console.error('Use a single public table name and column name.');process.exit(1);
}
const app=createGameSupabase({url,publishableKey,browser:false});
const result=await app.checkConnection(table,column);
console.log(JSON.stringify(result,null,2));
if(!result.readable) {
  console.log(result.reachable
    ? 'Supabase responded, but this table is absent or not readable by the public role. No data was modified.'
    : 'Supabase did not return an HTTP response. Check the project URL and network.');
  process.exitCode=1;
}
