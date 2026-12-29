# Free staging Worker deployment (D1)

Use the committed single ESM bundle `backend/deploy/worker.mjs`, reproduced
with `npm ci && npm run worker:build`. No dependencies or secret are embedded
in the bundle. Import/paste into a module Worker editor or use Wrangler
with this file as its entry point. This does not deploy automatically.

Apply `backend/d1/schema.sql` once to the existing staging D1 database
`one-shot-prompt-staging-html`. Bind it to **both** staging Workers as
`HTML_DB`. Do not configure R2. Existing Supabase auth, metadata, quota,
moderation and deletion-queue tables remain authoritative.

Use separate Workers with the same bundle:

| Variable | API Worker | Content Worker |
| --- | --- | --- |
| WORKER_MODE | api | content |
| API_ORIGIN | https://one-shot-prompt-staging-api.hotcometgames.workers.dev | same |
| CONTENT_ORIGIN | https://one-shot-prompt-staging-content.hotcometgames.workers.dev | same |
| ALLOWED_ORIGINS | https://one-shot-prompt-staging.pages.dev | same |
| HTML_DB | D1 binding | same D1 binding |

Disable preview URLs/aliases in the Workers dashboard; both modes explicitly
reject requests to any hostname except their configured origin regardless
of alternate enabled routes. Content mode accepts only GET /html/<slug> and
never API routes, CORS preflights, or scheduled cleanup. API mode denies
content routes. Both need the existing Supabase URL, publishable key and
server secret as the server-only binding; never put them in Pages. API mode
also needs the previously documented guest signing secret and rate limiter.
Set GENERATION_ENABLED=false, GROQ_ENABLED=false, MAINTENANCE_ENABLED=false
until separately verifying prerequisites; no inference provider credentials
are needed on the content Worker. Only API mode receives applicable provider
credentials. Configure maintenance only on the API Worker after the approved
Supabase migrations and D1 storage tests.

Verify on staging: exact API /health returns foundation readiness;
content /health and API /html/<slug> return 404; preview aliases return 403;
unknown public content returns 404. Test D1 success/immutable conflict,
private attempt preview, review, approved public preview, and cleanup
against a disposable staging challenge before launch. Never test with
production submissions.

[D1 limits](https://developers.cloudflare.com/d1/platform/limits/):
Free databases max 500 MB each, 2 MB per row/BLOB. The application limits
each HTML object to 32 KiB and uses a primary-key lookup, one atomic insert,
and at most 25 queued deletes per maintenance invocation. At 40 generations
per day maximum HTML payload growth is approximately 1.25 MiB/day before
cleanup and overhead. Monitor D1 database size/rows read and written;
[Free usage limits](https://developers.cloudflare.com/d1/platform/pricing/)
are shared per account and expire daily. Free queries fail on exhaustion;
the application fails closed, preserves queued cleanup for retry, and never
automatically enables billing or switches to R2. Set an operational stop
threshold below 500 MB (for example 400 MB) and review retention before
reaching it. Cloudflare Free plan verification is an external prerequisite.

Locally verified: real SQLite schema and simulated D1 binding, concurrent
conflict-only insert, byte/hash checks, retryable cleanup, isolated bundled
Worker routes; not an actual deployed Cloudflare D1 integration test.
