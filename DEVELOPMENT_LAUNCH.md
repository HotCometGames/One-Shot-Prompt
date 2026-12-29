# Development branch launch checklist

This branch adds a real-service path but still defaults to the existing, explicitly
labeled demo. It does not modify the public GitHub Pages deployment, hosted
Supabase configuration, Cloudflare account, Groq account, or Hugging Face account. Do not
enable paid resources. Do not make the branch the production deployment target
until integration tests, model benchmarks, and owner approval are complete.

## Google Identity Services

The public OAuth client ID was read from the existing Supabase Google authorize
redirect. This branch renders Google's official sign-in button, uses a new
cryptographically random nonce for each attempt, and exchanges Google's
ID token via Supabase `signInWithIdToken`. It does not rely on the existing
authorization-code flow's failing Google client-secret exchange.

In Google Auth Platform → Clients, verify that the matching web client's
Authorized JavaScript origins include the actual test frontend origin
(e.g. `https://hotcometgames.github.io` for the current site; no pathname,
and a separate HTTPS staging origin when approved). Keep Google enabled in
Supabase; do not disable nonce verification or paste secrets into a chat.
Use the intended owner's account to test the first real sign-in on staging;
verify the resulting profile and sign-out. This is still required, because
a mocked button test cannot establish actual Google/Supabase authorization.

## Staging infrastructure (explicit approval first)

1. Use the existing free Supabase project only after a safe staging-test plan.
   The three foundation migrations already exist. The development-only
   fourth migration `20261229112559_staging_quota_cleanup_and_review.sql`
   and fifth migration `20261229112609_pinned_groq_provider_budget.sql`
   were applied in order to the approved staging Supabase project on December 29, 2026.
   Filenames match the recorded hosted versions; generation and moderation remain
   disabled until the staged runtime and owner tests pass.
   Create a real, pinned provider/model configuration and scheduled challenge
   after confirming the provider's model revision and tested limits. Do not
   seed fake ranked projects. Verify OAuth, RLS, real authenticated votes, and
   concurrent guest claim/attempt integrity before public launch.
2. After the Cloudflare eligibility gate (January 15, 2027), configure an
   approved free, staging-only Cloudflare Worker and D1 database binding `HTML_DB`. See [D1 staging setup](backend/d1/DEPLOY.md).
   Do not make a production Pages deployment; use separate HTTPS staging origins.
   Set public project URL / publishable key, server-only secret key,
   random `GUEST_SIGNING_SECRET` of at least 32 characters, trusted `API_RATE_LIMITER` binding, `DAILY_GENERATION_LIMIT=10` for initial
   staging (hard database-backed cap, required), `ALLOWED_ORIGINS` and
   separate HTTPS `CONTENT_ORIGIN`. Set the Worker on two distinct origins
   (one API, one approved isolated-content origin); app, API, and content must
   not share cookies. Review free-tier limits and hard spending restrictions.
   Do not enable R2 or a paid Worker plan or add payment information without
   explicit approval. If the free tier cannot handle the API, benchmark and
   optimize rather than enable billing. Groq's server request is permitted
   only when a genuinely eligible, Free-plan account is configured.
3. Prefer Groq for the first approved staging challenge **only if eligible**.
   See "Groq setup and hard free-only limits" below. A safe fallback option
   for a later, independently pinned challenge is Hugging Face: once eligible, deploy the contents of `hf-space/` to an approved free
   ZeroGPU Gradio Space. Set its private callback secret to match the Worker,
   game API origin, model name, exact revision. Configure Worker's trusted
   `HF_SPACE_ORIGIN` to its exact `https://...hf.space` origin, with matching
   `HF_MODEL_NAME`, `HF_MODEL_REVISION` (40-character commit), and private
   `INFERENCE_CALLBACK_SECRET` of at least 32 characters.
   Validate model quality, costs, timing, anonymous Gradio API compatibility,
   rate limits, and the entire ticket/redeem/finish chain. The public Space
   accepts only a Worker-signed, prompt-bound, single-use attempt ticket.
   Client does not receive provider/server secret. Real generation must remain
   disabled until these checks pass.
4. After the new staging migration and D1 database are validated, enable
   `MAINTENANCE_ENABLED=true`; configure Worker Cron `*/15 * * * *` for
   bounded maintenance and deletion retries, and `15 3 * * *` for daily
   reconciliation (UTC). The queue waits at least 30 minutes and checks active
   DB references before object deletion. Only successful deletion is acknowledged.
   Establish production allocation limits and abuse rules before public beta;
   review D1 capacity and stop conditions if near free quotas.
5. Provision a named moderator role for an approved operator, not all users.
   Moderator-only authenticated endpoints `GET /moderation/queue`,
   `GET /moderation/preview?projectId=...`, and
   `POST /moderation/decision` with a project ID and approved/rejected
   decision require a verified active moderator/admin. The restricted arcade
   console `/#moderation` loads the review queue, presents a sandboxed HTML
   preview, and requires explicit approve/reject confirmation. Approval must
   match the exact reviewed title, description, tags and verified content hash.
   An owner edit invalidates a stale decision. A documented moderation policy
   and an approved operator assignment remain required before public launch.
   Owners publish only after moderation; pending/rejected projects remain
   private. Ordinary players cannot approve themselves.
6. For a staging-only frontend set `mode:'live'`, exact Worker `apiUrl` and
   separate `contentOrigin` in `src/game-config.js`; set Worker
   `GENERATION_ENABLED=true` only after the provider, rate limiter, storage
   and actual pinned daily challenge are verified. Never silently substitute a
   different provider/model in a released challenge. If a service is absent the app
   reports unavailability, does not invent projects or rankings, and
   does not consume a shot from an unconfigured Worker. Keep the production
   branch and public URL unchanged until approval.
7. Run a complete two-player staging exercise: guest generation, preserved
   draft, Google account claim, review, published isolated preview, share,
   authenticated second-player vote, reload, and one-shot rejection with
   concurrent requests. Test account deletion/reports and content moderation,
   no untrusted access to browser credentials or network, cleanup, and provider
   failure recovery before a public commercial launch. Verify concurrent
   Groq reservations across separate Worker requests and both model IDs,
   real usage reporting including reasoning, real 429/disabled behavior,
   and no automatic retry or alternate-provider call. Monitor limits with
   the eligible account administrator before increasing any cap.

## Groq setup and hard free-only limits

The preferred adapter uses Groq's OpenAI-compatible chat endpoint from the
Worker only, with a pinned production model, a single request per accepted
attempt, `reasoning_effort: low`, `include_reasoning: false`, no tools, and
bounded `max_completion_tokens`. The app does not call Groq directly, receive
its API key, use a paid proxy, or send identity/credentials to the model.
Do not put personal information into prompts. Disclose the external inference
provider and relevant data-handling terms before inviting real users.

**Eligibility and account ownership:** GroqCloud account registration requires
an eligible adult account holder. Cal is not yet 18. Do not create an account
using an inaccurate date of birth, ask another person to lend credentials,
share keys, or bypass the age restriction. If a parent/guardian genuinely
wishes to own and administer the account and the Customer Application, they
must independently verify with Groq that the proposed arrangement and end-user
audience (including minors, if applicable) are permitted, accept the applicable
terms themselves, and control account security, billing and data handling.
No adult ownership or eligibility has been verified and no Groq account or
credential has been accessed. If Groq does not permit the arrangement, wait
until the applicable eligibility conditions are satisfied. See
[Groq Services Agreement](https://console.groq.com/docs/legal/services-agreement).

**Free plan:** Official [Groq rate limits](https://console.groq.com/docs/rate-limits)
list the production `openai/gpt-oss-120b` and `openai/gpt-oss-20b` Free plan at
10 requests/minute, 100 requests/day, 8,000 tokens/minute and 200,000 tokens/day
per model as checked December 29, 2026. The actual organization/project limits
may differ. Use only a verified Free-plan project with no billing enabled or
payment details, and configure the provider-side project limits at or below its
actual allowance when available. Avoid other usage of that account while
testing. Use one active Worker/database budget ledger per Groq project; never
run staging and production simultaneously with the same key against separate
databases, because application counters would not be shared. Disable staging
before production cutover, and verify combined organization limits at Groq.
If provider policy/plan requires billing or the allowance changes,
stop. Application caps alone cannot guarantee an external provider's billing
behavior. The key must be owned by the genuine eligible administrator and
entered directly into Cloudflare Worker secrets (Dashboard → Worker →
Settings → Variables and Secrets → Secret, or the security prompt from
`wrangler secret put GROQ_API_KEY` on the approved staging Worker).
Never send it in chat, put it in Git, frontend config, Pages environment
variables, or a public Space.

Staging Worker configuration (public values except the actual secret):

| Setting | Initial staging | Hard application maximum |
| --- | --- | --- |
| `GROQ_ENABLED` | `true` only after approval and setup | Off by default |
| `GROQ_FREE_PLAN_CONFIRMED` | `true` only after eligible administrator verifies free plan | Otherwise fail closed |
| `GROQ_API_KEY` | private Worker Secret only | Never in source or browser |
| `DAILY_GENERATION_LIMIT` | 10 | 40 when using Groq |
| `GROQ_DAILY_REQUEST_LIMIT` | 10 | 40 per rolling 24h + 2m |
| `GROQ_DAILY_TOKEN_LIMIT` | 40,000 | 160,000 reserved tokens per rolling 24h + 2m |
| `GROQ_WINDOW_REQUEST_LIMIT` | 4 | 6 per rolling 2 minutes |
| `GROQ_WINDOW_TOKEN_LIMIT` | 6,500 | 7,000 reserved tokens per rolling 2 minutes |

For an approved Groq challenge, set `model_configs.provider='groq'`,
`model_name='openai/gpt-oss-120b'` (preferred quality benchmark) or
`'openai/gpt-oss-20b'` (compare in an unranked staging challenge),
`model_revision='provider-managed'`, and
`system_prompt_version='html-v1'`. Start with `max_output_tokens=2000`
(includes reasoning and visible HTML, then benchmark before adjusting),
`max_input_characters=1500`, `max_html_bytes=32768` and
`max_generation_seconds=30`. The model ID and settings cannot change during
a released competition. Groq may change the managed implementation behind its
model identifier, so exact weights cannot be guaranteed; suspend a challenge
if its pinned service becomes unavailable. No preview models, switching models,
auto-fallback or paid upgrades. A later Hugging Face challenge pins its own
provider and immutable model commit.

The SQL reservation serializes on one account-wide application lock across
models, users, and Worker instances before starting an attempt. It reserves
actual UTF-8 message bytes plus 1,024 tokens of conservative framing overhead
and the full completion/reasoning budget; no refund for unused tokens,
provider errors, cancellations or account deletion. This is a conservative
budget estimate, not Groq's exact tokenizer. The server compares returned usage
to it and rejects unexpected model IDs, missing/over-budget usage, or anomalous
reasoning counts. An anomaly or stale unsettled reservation pauses new dispatch
until an authorized operator investigates real provider usage. The two-minute
window and 15-second dispatch deadline are intentionally conservative under
bursts; daily capacity is the lower of request and token ceilings, not a
guarantee of 40 plays. Worker fetch times out at no more than 25 seconds.
If a provider call fails after reservation, the attempt ends and the full
reservation remains counted, with no retry or fallback. Requests rejected by
the local quota before reservation consume no shot.

Verify the official provider limits, real Free-plan status, actual reasoning
accounting, and quality/latency on the approved HTTPS staging site using the
eligible administrator's genuine key. The staged tests here use mocked Groq
responses only; no real API request or paid resource has been used.

## Local checks

```sh
npm ci
npm test
npm run supabase:test-schema
npm run dev
```

For optional browser smoke tests, install Playwright in your local development
environment and set CHROMIUM_PATH if necessary, then run
`node scripts/browser-smoke.mjs` (Groq) or
`SMOKE_PROVIDER=huggingface node scripts/browser-smoke.mjs`. The tests use mocked external services;
it is not proof of a hosted OAuth login, Groq inference, Hugging Face GPU execution, D1 storage,
or Cloudflare deployment. These must be checked on the actual staging service.

A local probe of the real Google widget on `http://localhost:5175` reached the
sign-in modal but the environment could not load Google’s SDK
(`ERR_EMPTY_RESPONSE`) even after the owner authorized that origin. No real
login was attempted; repeat only on genuine HTTPS staging when available.
