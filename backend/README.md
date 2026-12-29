# One Shot Prompt — backend foundation

This phase is deliberately additive: the existing GitHub Pages UI, `src/services.js`, demo data and mock generation stay intact. Do not switch production traffic until the database, real model, moderation and isolated content delivery pass deployment tests. This branch contains only browser-safe public configuration, no privileged credentials, and does not enable any paid resource.

## Contents

- `supabase/migrations/20261229035840_foundation.sql`: tables, indexes, foreign keys, profile bootstrap, deny-by-default RLS and explicit column grants.
- `supabase/migrations/20261229035907_operations.sql`: service-role-only transactions for attempts, claims, metadata, publishing, votes, deduplicated plays, snapshots, reports, deletion and maintenance.
- `supabase/migrations/20261229035914_read_api.sql`: paginated card and profile projections plus moderator-only approval RPC.
- `supabase/tests/foundation.sql`: rollback-only smoke test against a disposable Supabase instance.
- `backend/worker.mjs`: Cloudflare Worker-style HTTP boundary (not deployed).
- `backend/worker.test.mjs`: Node tests without external services.

## Hosted deployment status

The existing Supabase project `nggmyngejzkusoevebdx` was deployed after explicit approval on December 28, 2026 (America/New_York). All three migrations were applied verbatim through the Supabase connector; the repository filenames match the versions assigned by its migration history. All 15 public tables have RLS enabled, privileged RPCs and statistic writes are restricted, and the public Data API returned HTTP 200 with an empty `challenges` result. No production challenge, model configuration, project, or fake ranking was seeded.

Security advisor: six informational no-policy notices are expected for server-only tables that deny browser roles. Performance advisor: four foreign-key indexes are candidates for a future approved optimization migration; new indexes are also reported as unused on the empty database.

## Configure Supabase (free project)

1. Create a project named `one-shot-prompt` on the free plan, with an owner-controlled database password and preferred region. Do not upgrade or enable paid add-ons. This repository does not create the cloud project.
2. Apply all migrations, in filename order, to a **disposable test database first**. With a configured Supabase CLI/local stack, use the migration workflow; alternatively execute each migration once in the test project's SQL editor. Run `supabase/tests/foundation.sql` there and confirm it rolls back. After review, apply to the actual free project. Never run the fixture on a database containing active challenges.
3. Enable Google as an OAuth provider in Supabase Auth only after configuring Google's OAuth application and the exact redirect URL shown by Supabase. Store the OAuth client secret only in provider configuration. Add exact frontend callback URLs for deployed and local testing origins. The frontend will use the public Supabase project URL and publishable/anon key, not the service-role secret.
4. Create a model_config and manually schedule a daily challenge, with UTC midnight starts and explicit end/vote-close timestamps. Do not seed fake production rankings or use a fake model configuration for ranked play. The exclusion constraint prevents overlapping scheduled challenge windows.
5. Schedule the separate maintenance and reconciliation RPCs using a trusted scheduler after testing. Maintenance finalizes due challenges, expires abandoned drafts and trims play receipts. Reconciliation refreshes recent likes and verifies aggregate counts. The storage deletion queue must be consumed with retries by a trusted object-storage job.

## Worker configuration and contract

Store these only in deployment bindings/secrets:

| Binding | Purpose |
|---|---|
| SUPABASE_URL | Project URL |
| SUPABASE_PUBLISHABLE_KEY | Public key for Auth token verification (legacy SUPABASE_ANON_KEY also supported) |
| SUPABASE_SECRET_KEY | Privileged server-only key (legacy SUPABASE_SERVICE_ROLE_KEY also supported) |
| GUEST_SIGNING_SECRET | Random secret, at least 32 bytes of entropy; never public |
| ALLOWED_ORIGINS | Comma-separated exact first-party frontend origins |
| API_RATE_LIMITER | Trusted Cloudflare rate limiter binding; tune quotas prior to launch |
| HTML_BUCKET | Future R2 object binding; absent in phase 1 |
| CONTENT_ORIGIN | Future separate isolated project serving origin; absent in phase 1 |

The Worker verifies access tokens against Supabase Auth. Guests receive a signed temporary opaque token, stored as a SHA-256 digest in the DB, sent back via `X-Guest-Token`. Persist this token through the Google redirect until claim completes; never include it in URLs. All write routes take validated IDs derived from credentials, never the user ID in a request body. CORS is a browser defense, not authentication. Rate limiting is a required deployment binding and the API fails closed for writes if absent.

| Method | Route | Notes |
|---|---|---|
| GET | /health | Foundation status |
| GET | /challenge | Active challenge and prompt limit |
| GET | /session | Safe profile or null |
| POST | /guest | Issue signed guest token; rate-limited |
| GET | /attempt?challengeId=UUID | Own attempt, no object key |
| POST | /generate | Disabled; does not reserve/consume a shot |
| POST | /draft | challengeId, title, description, tags |
| POST | /claim | challengeId + both user bearer and original guest token |
| POST | /project/save | challengeId; requires verified durable HTML |
| POST | /project/publish | projectId; requires approval and content origin |
| GET | /projects?sort=recent&limit=20&offset=0 | recent/trending/daily/all-time, optional tag/challengeId |
| GET | /project?id=SLUG | Public card only |
| POST | /vote | projectId, liked boolean (idempotent desired state) |
| POST | /play | projectId; deduplicated by visitor and UTC day |
| GET | /profile | Account-owned projects, drafts, totals, ranks |
| POST | /profile/username | username |
| POST | /report | projectId, reason |
| POST | /project/delete | projectId; queues object cleanup, retains used-shot marker |
| POST | /account/delete | Disabled until recent re-auth and safe deletion workflow |

## Decisions and remaining work

- Guest retention defaults to 24 hours; UTC calendar boundaries are used for metrics. Configure exact voting windows and generation limits per challenge. Failed shots consume the ranked attempt in this foundation, pending an explicit policy for provider failures.
- Account role/status are separate from profiles, so public profile reads cannot disclose privileged account fields. Usernames start as non-email UUID-derived placeholders and can be changed. Avatar is initially empty.
- Daily ties break using earlier publication time then project UUID. Live daily standings and lifetime rankings sort by likes; after finalization, daily ranks use the snapshot. Post-close votes are accepted only after finalization, affecting lifetime standings but not the snapshot. Moderation/removal may hide snapshot entries without renumbering others.
- Projects use a private/pending default and require a trusted moderation approval before publication. The content origin must not share application/auth cookies, and the iframe must use sandbox without allow-same-origin, restrictive CSP (no network connections/forms/navigation), and no auth-token transfer. Neither a moderation service nor content delivery is implemented yet.
- Real generation must validate prompt policy, enforce input lengths and generation limits, atomically reserve/start once, store the verified self-contained HTML at its attempt key, then complete/fail with a server-computed hash and size. Guests must retain a short-lived object until claim; storage cleanup must not remove claimed objects. Do not apply blanket expiration rules to all attempts. Add provider timeouts, rate limits, quota caps and stale-generation handling before enabling this endpoint.
- The database ranks within bounded response pages, but computing global ranks still scans eligible projects. Benchmark on real data; cache public pages without viewer-specific liked state, and move expensive ranks/trending to cached aggregates if needed.
- Do not switch gameplay to this API yet. Map the existing mock method names and status fields in a production adapter; preserve the trusted guest token/draft across auth, fetch actual isolated content, and add paginated frontend requests. Google OAuth is integrated separately from the demo gameplay. Demo projects and votes cannot become real account data.
- A production-ready account deletion workflow, moderation and report review, scheduled jobs and storage cleanup consumer, inference/R2 integration, Cloudflare deployment, guest abuse testing and live database/concurrency tests are still outstanding. Supabase Auth users can be deleted by authorized operators, but user-facing deletion remains disabled until snapshot and object cleanup handling are tested.

## Verification

Run `node --test backend/worker.test.mjs` with Node 20+ (no dependencies). This exercises origin checks, authentication, request-identity spoofing, signed guest tokens, rate-limit fail-closed behavior and disabled inference. The SQL test is prepared but must run against an actual disposable Supabase/Postgres environment. Before launch also test concurrent reservations/claims, simultaneous votes and finalization, OAuth callbacks, moderation and deletion, RLS with real anon/authenticated tokens, storage lifecycle, isolated iframe behavior, and infrastructure costs.


## Connection to the existing hosted project

Project ref: `nggmyngejzkusoevebdx`. The CLI and JavaScript SDK are installed as project dependencies, and `supabase/config.jsonc` declares only intended project settings for review (do not push yet). The public connection values are in `.env.example`; copy it to `.env.local` in your checkout, which Git ignores. Do not add actual secrets to version control. The local server serves only frontend assets, not env files, configuration, or backend source.

The real SDK connection module is `src/supabase-client.js` and now powers the real Google login UI when the browser bundle is built. Execute:

```sh
npm ci
# Create .env.local from .env.example only if .env.local does not already exist.
npm run supabase:check
npm run supabase:build
npm test
npm run supabase:test-schema
npm run dev
```

The initial SDK read-only probe received PGRST205 before the migrations. After deployment the Data API returned HTTP 200 with an empty `public.challenges` result, confirming the application key and table permissions. No temporary table or production data was created. The Auth health check also succeeded. The generated browser bundle exposes the public URL and publishable key only; the explicitly public-only bundle is tracked for branch-based GitHub Pages hosting. Rebuild it with only the public environment values whenever the SDK source changes. The Google provider is enabled on the hosted project. The frontend uses PKCE, verifies the authenticated user with Auth, reads the public username from profiles, and observes session changes. Email and tokens are not rendered. Complete an actual browser sign-in before launch. The allowed redirect URL must match the exact app URL (including pathname); add the local test URL in Supabase Auth URL Configuration if it is not already allowed. For production deploy, build with the public env values and include index.html, favicon.svg, and src/ (including src/generated/supabase-client.js) as static assets. Never serve .env files, node_modules or backend source. GitHub Pages hosts the authentication-enabled demo frontend; no Worker or storage deployment is implied. The app still uses local demo data for generation, projects, votes and rankings; actual project claiming and publishing are not connected.

### Owner login and migration approval

Run these in the repository checkout in your own terminal:

```sh
npx supabase login
npx supabase link --project-ref nggmyngejzkusoevebdx
npx supabase migration list --remote
npx supabase db push --dry-run --remote
npx supabase config diff
```

Use the browser login prompts and do not paste any tokens or database passwords into chat. The CLI session is local to the terminal where you authenticate, not shared with ChatGPT's managed workspace. Review and approve the preview before executing any hosted write. If existing hosted tables are present, do not apply the foundation until the schema is compared; a remote baseline/pull must also be explicitly approved. The initial three migrations were applied by the Supabase connector after approval, not by CLI `db push`. No `config push`, storage changes, or Edge Function deployments were performed. No Edge Functions are required for the current planned Worker stack.

The requested `npx plugins add supabase-community/supabase-plugin --yes` command returned repository not found in the managed workspace. The fallback `codex mcp add` could not persist to its read-only global config. On a Codex installation you control, project-scoped read-only inspection can be configured with:

```sh
codex mcp add supabase-one-shot --url 'https://mcp.supabase.com/mcp?project_ref=nggmyngejzkusoevebdx&read_only=true'
```

The first MCP connection prompts for Supabase sign-in. Restart the agent if required. For ChatGPT, connect the official Supabase app instead; only approved write operations should use an authorized write-capable connection.

### Embedded PostgreSQL test caveat

`npm run supabase:test-schema` applies all three migrations to an ephemeral PGlite PostgreSQL instance with stubbed Supabase Auth schema/roles, then runs the rollback-only SQL smoke test. This validates SQL syntax and basic transactional behavior independently of the hosted project. It does not verify the real hosted Auth schema, PostgREST grants, database extensions/version, concurrency, OAuth settings, or production security. Use the real linked database after approval to verify those separately.
