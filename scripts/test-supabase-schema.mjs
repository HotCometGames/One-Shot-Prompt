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
 await db.exec(await readFile(join(root,'supabase/tests/bounded_retry.sql'),'utf8'));
 console.log('PASS bounded retry identity/network/unchanged prompt/cap, separate dispatch and immutable success');
 const seed=await readFile(join(root,'supabase/seeds/daily-release-first-ten.sql'),'utf8');
 await db.exec(seed);await db.exec(seed);
 const {rows}=await db.query(`select count(*)::int as days,min(starts_at)::text as start,max(ends_at)::text as finish from public.challenges where release_day is not null`);
 if(rows[0].days!==10||!rows[0].start.startsWith('2026-12-31 06:00:00')||!rows[0].finish.startsWith('2027-01-10 06:00:00'))throw Error('unexpected schedule '+JSON.stringify(rows));
 const boundary=await db.query(`select count(*)::int as n from generate_series(1,10) d where (select count(*) from public.challenges c where c.release_day is not null and c.starts_at<=timestamp with time zone '2026-12-31 06:00:00+00'+(d-1)*interval '24 hours' and c.ends_at>timestamp with time zone '2026-12-31 06:00:00+00'+(d-1)*interval '24 hours')=1`);
 if(boundary.rows[0].n!==10)throw Error('daily rollover overlap/gap');
 console.log('PASS ten stored daily challenges, idempotent seed, midnight CST rollover and exact bounds');
}catch(e){console.error('FAILED',e.message,e.code,e.detail,e.where,e.position);process.exitCode=1}
finally{await db.close()}
