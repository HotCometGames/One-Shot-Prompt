import {PGlite} from '@electric-sql/pglite';
import {readFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';
const db=new PGlite();
try{
 await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS; CREATE SCHEMA auth;
 CREATE TABLE auth.users(id uuid primary key,aud text,role text,email text);
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 GRANT USAGE ON SCHEMA auth TO anon,authenticated,service_role;
 GRANT EXECUTE ON FUNCTION auth.uid() TO anon,authenticated,service_role;`);
 const root=process.cwd();
 for(const file of (await readdir(join(root,'supabase/migrations'))).sort()){
  if(!file.endsWith('.sql'))continue;
  await db.exec(await readFile(join(root,'supabase/migrations',file),'utf8'));
  console.log('PASS migration',file);
 }
 await db.exec(await readFile(join(root,'supabase/tests/foundation.sql'),'utf8'));
 console.log('PASS foundation smoke test (embedded PostgreSQL with mock Auth schema)');
 await db.exec(await readFile(join(root,'supabase/tests/staging_safety.sql'),'utf8'));
 console.log('PASS staging quota, review-version, and cleanup smoke test');
 await db.exec(await readFile(join(root,'supabase/tests/groq_budget.sql'),'utf8'));
 console.log('PASS pinned model, Groq account cap, no-refund and anomaly-stop smoke test');
 await db.exec(await readFile(join(root,'supabase/tests/username.sql'),'utf8'));
 console.log('PASS username onboarding, collision, rename, permissions, suspension');
 await db.exec(await readFile(join(root,'supabase/tests/friends_beta.sql'),'utf8'));
 console.log('PASS friends beta verified votes, cross-account state, reports, removal and grants');
 await db.exec(await readFile(join(root,'supabase/tests/guest_release.sql'),'utf8'));
 console.log('PASS release network replay prevention, guest claim, review and persisted voting');
}catch(e){console.error('FAILED',e.message,e.code,e.detail,e.where,e.position);process.exitCode=1}
finally{await db.close()}
