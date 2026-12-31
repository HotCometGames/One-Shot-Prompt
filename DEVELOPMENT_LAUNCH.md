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

**Eligibility and account ownership:** [Groq Services Agreement](https://console.groq.com/docs/legal/services-agreement)
(Sections 2, 3.1–3.2, 6.2–6.3, last modified June 22, 2026) distinguishes
direct Cloud Services/account access (18+) from access through a Customer
Application. Section 6.3 places legal/privacy compliance responsibility on
the Customer when the app is intended for or likely used by under-majority
users. The parent is confirmed as genuine Groq account administrator, owner
of the isolated free project and key, and is responsible for permissions,
privacy, applicable notices/consents, and billing. Caleb is an app end user
only, not a GroqCloud account user; no direct console access, key sharing,
inaccurate age, or unofficial proxy. The narrowly scoped test below sends one
fixed non-personal prompt; any broader launch requires separate legal,
privacy, youth safety, and provider-terms review and approval.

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
| `DAILY_GENERATION_LIMIT` | 10 | 10 when using Groq |
| `GROQ_DAILY_REQUEST_LIMIT` | 10 | 10 per rolling 24h + 2m |
| `GROQ_DAILY_TOKEN_LIMIT` | 40,000 | 40,000 reserved tokens per rolling 24h + 2m |
| `GROQ_WINDOW_REQUEST_LIMIT` | 4 | 4 per rolling 2 minutes |
| `GROQ_WINDOW_TOKEN_LIMIT` | 6,500 | 6,500 reserved tokens per rolling 2 minutes |

For an approved Groq challenge, set `model_configs.provider='groq'`,
`model_name='openai/gpt-oss-120b'` only for the restricted test,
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

### Restricted Groq staging exercise (one verified end-user account)

Groq is **not** a public generation option here. The eligible parent genuinely
owns/administers the Groq account and isolated Free project. The designated
tester signs into their own game account, never the Groq dashboard or key.
The initial test uses only the fixed non-personal sample in
`src/staging-test.js`, with no account identifiers, email, name, arbitrary
prompt, or private project metadata sent to Groq. No guests, alternate
accounts, or public access. All relevant notices/consents and applicable
youth privacy obligations remain the Customer's responsibility per Sections
6.2 and 6.3 of the agreement. Public launch is a separate decision.
Keep the normal Pages URL in demo mode; the isolated staging test entry is
`https://one-shot-prompt-staging.pages.dev/?staging-test=1#today`.
The query parameter grants no access: the Worker checks verified Supabase Auth,
the exact allowlisted app user UUID, their active status, the scheduled
challenge UUID and short UTC expiration. The server accepts only the fixed
sample, including fixed challenge context, before quota reservation.
Before enabling anything, verify the intended app account and active status
without accessing credentials or private identity material. Owner sets these
private Worker bindings (not Git, not browser):
- `GROQ_TESTER_USER_ID`: canonical lowercase Auth UUID of that verified test user only.
- `GROQ_TEST_CHALLENGE_ID`: canonical lowercase UUID of the one explicit private test challenge.
- `GROQ_TEST_EXPIRES_AT`: UTC `YYYY-MM-DDTHH:MM:SSZ`, at most 60 minutes ahead.
- `GROQ_API_KEY`: adult-managed isolated Free project key, stored as encrypted Worker secret.
- Keep `DAILY_GENERATION_LIMIT=10`, `GROQ_DAILY_REQUEST_LIMIT=10`,
  `GROQ_DAILY_TOKEN_LIMIT=40000`, `GROQ_WINDOW_REQUEST_LIMIT=4`,
  `GROQ_WINDOW_TOKEN_LIMIT=6500` or lower. Confirm account/project free caps
  and no billing upgrade independently. Only the pinned production
  `openai/gpt-oss-120b` model is approved in this project.
- After verified deployment and explicit owner authorization for the test
  window, set `GROQ_ENABLED=true`, `GENERATION_ENABLED=true`,
  `GROQ_FREE_PLAN_CONFIRMED=true` for the isolated API Worker only.
  Git-managed settings remain false by default.

Suggested reviewed seed (do not execute until separately approved; ensure no
other active challenge first). Replace time values with explicit UTC values
covering the planned short test; capture the generated challenge UUID:
```sql
begin;
lock table public.challenges in exclusive mode;
do $$ begin
  if exists (select 1 from public.challenges where status='scheduled'
    and starts_at<now()+interval '31 minutes' and ends_at>now()) then
    raise exception 'Overlapping challenge; cancel or wait before private test';
  end if;
end $$;
with m as (
  insert into public.model_configs(provider,model_name,model_revision,
    system_prompt_version,max_input_characters,max_output_tokens,
    max_html_bytes,max_generation_seconds)
  values ('groq','openai/gpt-oss-120b','provider-managed','html-v1',
    700,3000,32768,30)
  returning id
)
insert into public.challenges(challenge_number,title,description,starts_at,
  ends_at,voting_ends_at,model_config_id,status)
select coalesce((select max(challenge_number) from public.challenges),0)+1,
  'Private staging test','Build a small self-contained interactive game.',
  now(),now()+interval '30 minutes',now()+interval '31 minutes',id,'scheduled'
from m returning id,starts_at,ends_at;
commit;
```
Challenge metadata is not a secret; real generation readiness is only exposed
to the allowlisted authenticated tester. Verify anonymous /health is false,
anonymous /challenge is null, a non-allowlisted account receives no challenge,
and direct /generate is denied before any reservation or provider call. The tester
runs the fixed non-personal sample prompt in the browser, checks the isolated sandboxed
preview and optional private draft. Project creation/publication is forbidden
for Groq test output, even for the tester. Inspect usage counts and D1 integrity
without sharing the generated output. Confirm duplicate requests cannot
consume a second shot. Disable all three enable flags after the test, remove
the allowlist/challenge/expiry bindings, revoke the test key if no longer
needed, and cancel the scheduled challenge if still active. Preserve budget
ledger; follow the existing private-object cleanup policy. Never leave a
public Groq test enabled or activate production.

### Restricted creative beta v1 (generation stays OFF by default)

The separate `GROQ_PRIVATE_BETA_ENABLED=false` deployment setting is required
in addition to the existing disabled generation/free-plan flags. Never turn
it on merely because the prior fixed-sample test was authorized. The verified
adult Groq account administrator must explicitly approve this expanded test,
including relevant notices/consents; the designated end user independently
confirms transmission at the prompt confirmation screen. Continue to use the
exact verified active tester UUID, one pinned challenge UUID, and expiry
within 60 minutes. No guests, other accounts, public release or publication.

For a new private challenge, use the previously reviewed seed with title
`Private creative beta v1` and description `Design an original playable browser game.`
Only that immutable title activates the new quality context, and only with the
new flag enabled. Do not update the existing released challenge or attempt.
Use 600 maximum input characters, 3000 or at most 4000 completion tokens
subject to total reserved token bound <=6500, HTML byte cap 32768, 30s timeout,
and the existing Groq 120b pinned config. Application caps now reject any
configuration exceeding 4 requests/2 minutes, 10 requests/24h+2m,
6500 reserved tokens/2 minutes, or 40000 reserved tokens/24h+2m.
The historical SQL quota ledger is unchanged and not reset.

The textarea accepts custom game descriptions made from a broad common game
vocabulary (arcade, physics, puzzle, maze, platformer, racing, visual style,
controls, difficulty), not arbitrary unrestricted text. The Worker checks
the vocabulary, length, punctuation and number limits, and rejects missing
explicit consent before rate limiting/reservation/provider calls. Unknown
names, URLs, email addresses, code and unsupported words are rejected; this
is deliberately conservative and can reject legitimate ideas. It is not
proof that PII, abuse, or coded meaning can never appear. Do not enter personal
details. Do not expand to unrestricted text without a reviewed moderation
and privacy architecture independent of the provider. Provider context is
fixed, user prompt excludes account metadata. The initial beta does not send
credentials, user identity or saved draft metadata. Output screening blocks
common network/storage/communication/embedding/input capabilities and obvious
unsafe content, but is not proof of safety or playability; isolated sandbox,
CSP, content storage and private result restrictions still apply.

Quality changes are scoped to the new test challenge: responsive visuals,
actual goals/state transitions, instructions, progress/feedback, appropriate
controls and restart. No model fallback or extra inference calls. Test
multiple distinct game types, inspect actual controls and win/lose/reset
behaviors, and record result length, latency, token usage and quality issues
without personal data. The local deterministic mock tests exercise memory
matching, maze win state and arcade scoring and restart at mobile and desktop
widths. They prove preview mechanics, not real Groq quality. Real comparative
tests still require explicit authorization, one attempt per separately
scheduled challenge, and the adult administrator's approval. Disable the
expanded-beta and generation flags/remove allowlist when done.

### Shareable friends beta (staging only)

`https://one-shot-prompt-staging.pages.dev/?friends-beta=1#explore` is the
shareable entry. Anonymous visitors can play three original, reviewed static
starter games without an account, Groq inference, or a database play receipt.
The UI labels these as starters, not generated competition entries. Optional
Google sign-in stores the account email in authentication only; the chosen
non-identifying username is used publicly on approved entries. Starter likes
are persisted as one row per verified account/game, and the starter board
ranks genuine aggregate likes. Reports use four fixed categories, not
free-text personal information; the operator reviews reports and can disable
a starter by setting its enabled column false. No prior private output or
attempt is published; generated results stay private. For profile privacy,
direct browser reads of profiles are now own id/username only; approved
project cards use username, not internal user IDs or avatars. Rollback of
those read restrictions if a genuine regression occurs is limited to
restoring the old profiles_read policy, SELECT grant, and projects user_id
column grant; do not drop votes or historical data.

The operator can approve individual friends after their Google sign-in and
username setup. They provide only their chosen username to the parent admin;
the admin resolves the exact authenticated account UUID from profiles.
No public self-enrollment or shared code. The admin verifies permission and
privacy/consent requirements (including for minor users per
[Groq Services Agreement](https://console.groq.com/docs/legal/services-agreement)
sections 3.1, 6.2, 6.3 and the [AUP](https://console.groq.com/docs/legal/ai-policy)
and [data handling](https://console.groq.com/docs/your-data)), then adds that
UUID for exactly one scheduled challenge to friends_beta_eligibility with
enabled=true and expiry at/before the challenge end. This record is
service-role/administrator only. The challenge title must be exactly
`Friends creative beta v1`, same harmless prompt vocabulary, explicit
Groq consent, quotas, sandbox, output screen and private draft rules as the
earlier restricted beta. Set `FRIENDS_BETA_CHALLENGE_ID` and
`FRIENDS_BETA_EXPIRES_AT` (canonical UTC seconds, <=60min) on the API Worker,
then only after verified enrollment and approval enable
`GROQ_FRIENDS_BETA_ENABLED`, `GROQ_ENABLED`,
`GROQ_FREE_PLAN_CONFIRMED`, and `GENERATION_ENABLED`. Keep the separate
private-tester flag off; scope one slot per eligible account and shared
existing 10/4 request, 40000/6500 token caps. Disable all flags at expiry;
never reset attempts or budget ledger. An eligibility record alone is not
authorization to enable service. No unrestricted public generation or
publication; any public generated project requires separate reviewed workflow
and approval rather than reusing private-test data.

### Clean-root guest-first release (staging, real inference disabled)

The same Pages root (no query string) now opens Today. Explore merges
reviewed approved projects and clearly labeled starter games, with real likes.
If a valid release challenge is active and provider explicitly enabled, a
guest can create, privately preview, enter screened metadata, then choose
Google sign-in to claim and submit for moderator review. Account creation is
not required before generation. The prior private-test outputs remain private.

The new release migration adds a transactional keyed network digest ledger,
not raw IPs (IPv4 address or normalized IPv6 /64; applies to both guest and
registered attempts). One network/challenge may reserve once, so clearing
cookies does not reset the allowance; this may limit households sharing a
network. The DB still atomically enforces the one-attempt identity and shared
4/10 requests, 6500/40000 reserved tokens. No bypass by rotating guest tickets;
cross-network abuse remains possible but the global cap is hard.
Network digests expire 24h after challenge end; operator calls the service-only
`purge_expired_release_networks()` after expiry. Guest tokens expire 24h;
run existing bounded expiry and reference-safe private storage cleanup as
scheduled. Do not erase budget history.

Public creation Pilot gates: exact challenge title `Public creative beta v1`,
`PUBLIC_BETA_CHALLENGE_ID`, `PUBLIC_BETA_EXPIRES_AT` canonical UTC seconds <=60min,
`GROQ_PUBLIC_BETA_ENABLED` plus `GROQ_ENABLED`,
`GENERATION_ENABLED`, and `GROQ_FREE_PLAN_CONFIRMED` all explicitly enabled only
after verified administrator review. Friends/private flags remain off.
Cloudflare Worker uses trusted request.cf.country to restrict creation to US.
Missing/other countries fail closed; no user address sent to Groq. Server
validates consent version, eligible response, heuristic free-text risk screening, exact
challenge and signed guest identity before quota. The browser asks neutral
eligibility categories before initial sign-in or provider submission, retains
a session-only eligibility decision to prevent simple back-button changes,
and permits ineligible visitors to play reviewed starters. The age screen is
self-attested; it is not verifiable age or guardian consent. Direct identity
provider APIs cannot independently validate age. Administrator must
determine audience, jurisdiction, actual permission requirements and
appropriate verification (including verifiable parental consent wherever
required) before real public creation; do not claim COPPA compliance merely
because this form exists. Refer to
[FTC COPPA guidance](https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions)
and [Groq agreement §§6.2–6.3](https://console.groq.com/docs/legal/services-agreement).
No under-13 creation/sign-in in the intended UI, no ads, data sales or
training use by the application. Link the public privacy notice; confirm an
approved public operator contact, reporting/removal handling and retention
process before wider activation. The account removal request queue is
authenticated and service-only; operator verifies requests and performs actual
removal, which is not automatic. No fake votes or public private-test entries.

The local mocked browser test exercises clean-root underage denial without
a token or inference, eligible guest generation, sandbox preview, Google
claim, private review, approved project visibility and likes. Embedded SQL
tests network reset denial and unchanged quota, cross-user claim, pending
review/public after approval, duplicate vote prevention and removal requests.
Real public provider inference remains disabled until those operator gates
are confirmed and a cleanup schedule is set.

The approved public privacy/support address is hotcometgames@gmail.com.
Parent/admin owns privacy case handling and verifies removal requests.
Moderation: the existing trusted Worker /moderation/queue requires a verified
active admin/moderator account, /moderation/preview verifies the stored bytes
and returns exact review snapshot, /moderation/decision requires the reviewed
snapshot and explicit decision; then the owner must publish. No anonymous
approve endpoint; do not grant moderator authority without administrator
approval. Only user-submitted pending projects are reviewed. Parent/admin can
review pending metadata and authorize assigned review, never share private
drafts publicly. Reports and removal requests are checked by the operator.

Restricted operator review without elevating a shared account: list only
`public.projects` rows where moderation_status='pending' and visibility='private'
and joined challenge title is Public creative beta v1. An opt-in submission
record (not merely a private attempt) is required. Read only the chosen
project's title/description/tags/hash/size/storage key in the authorized
staging database, then load exactly that D1 object, verify byte count and
SHA-256 against the snapshot, inspect the sandboxed game and test controls.
Report review recommendation to parent/admin; do not expose raw private
prompt or any account email. After explicit operator approval for that
snapshot, a trusted administrator transaction locks challenge then project,
verifies pending/private and exact snapshot, calls finalize_challenge, and
updates only moderation_status (approved or rejected), preserving private
visibility. A changed snapshot or missing/corrupt HTML aborts the action.
The owner must subsequently publish their approved project through their
authenticated /project/publish route. No role elevation of shared account,
no public admin endpoint, no automated approval/publication. For removal
requests, parent/admin verifies the requesting authenticated account and
handles removal of linked public projects, identity and data, preserving
nonidentifying quota totals and object reference-safe deletion. The operator
monitors pending reviews, reports and removal requests during pilot.

### Free-text pilot hotfix
Natural Unicode game descriptions now accept arbitrary ordinary vocabulary with a 600-character cap. The browser and Worker apply heuristic checks for contact details, credentials, explicitly unsafe themes, executable code, rule bypass and unauthorized access; the model treats supplied text as untrusted game-design data and refuses unsafe requests. Existing HTML structural/output screening, sandbox, independent review, consent and network/rolling caps remain. Automated screening is imperfect and will not identify every unsafe or personally identifying phrase; no promise of complete moderation. No extra moderation inference or provider cost.

## Ongoing daily release (initial ten days)
Hosted additive migration `20261231050555_daily_release_schedule.sql` introduces immutable public release-day markers and pinned `html-v2` safety instructions. The deterministic `supabase/seeds/daily-release-first-ten.sql` seed is idempotent and was applied and verified against staging only. Public day #1 begins Dec 31, 2026, 00:00 America/Chicago; day #10 ends Jan 10, 2027, 00:00 America/Chicago (06:00Z). Voting remains available 24 hours after each daily creation closes. No challenge after day #10 is automatically invented. Existing four historical tests and private attempts are retained.

The staged root opens the lab. `GROQ_DAILY_RELEASE_ENABLED` + `GENERATION_ENABLED` + `GROQ_ENABLED` + `GROQ_FREE_PLAN_CONFIRMED` are the four operational switches; leave all three private/friends/old-public flags false. No individual challenge IDs or expiry vars need changing each day. The Worker demands current database challenge with positive release_day, pinned model/contract, US network eligibility, consent and eligible age response before reservations. No active scheduled challenge means no creation. Shared hard caps 10 requests / rolling 24h+2m, 4/2min, reserved 40000/6500 tokens; no billing or fallback. For safety disable GENERATION_ENABLED first, then the other three flags. Never enable until matched frontend and backend verified.

Maintenance: staging API only has free Worker Cron Triggers every 30 minutes and at 03:15 UTC for likes reconciliation; `MAINTENANCE_ENABLED` defaults false until operator verifies configuration, then may remain true even if inference is disabled. Each run calls service-only maintenance and purges logged expired network digests, queues only expired unclaimed attempts, preserves claimed/published objects and the nonrefundable Groq ledger, and limits D1 work to eight reference-checked queue entries (below Workers Free 50 subrequests), retrying stale failures. Verify logs after enabling, not merely config. No cron on content worker. Parent/operator checks pending submissions and privacy/removal requests; never auto-publish. Schedule next challenge batch before Jan10; no silent quota increases or wider geographic eligibility.

## Daily generation reliability and account removal
A failed ranked shot records a sanitized failure reason, never raw prompt/HTML or provider payload. A single explicit retry can be offered within ten minutes only after a definitive provider HTTP429 refusal with no returned output, or safety-screened HTML fails pre-storage format validation. Exact original prompt hash, same authenticated or guest identity/network, same model and challenge; distinct additional budget reservation, original ledger preserved and no successful output ever replaced. No retry for unsafe output, ambiguous historical errors, timeouts, storage faults or usage anomalies. Rate and token capacity still apply.
Eligibility remains effective server-side, with a one-time neutral eligibility step in each browser session and a privacy link; no birth date retained. Account deletion is user-initiated only: explicit confirmation plus verified same user's fresh Google OAuth session (under five minutes), no concurrent generation, transactionally delete owned app/auth rows. Non-identifying ledger and network cap preserved; HTML storage cleanup uses existing bounded reference checks and cron. Keep the privacy contact available for requests or inaccessible accounts. Never use a real account to test deletion; use disposable fixtures.

### Duplicate-shot and device-eligibility UX
For the daily release, the trusted Worker interprets unique constraint conflicts in the generation reservation context, not as username collisions. Only a verified current account/guest's exact-prompt completed result may be recovered without inference. In-progress, prior failed, eligible retry, and shared-network conflicts have different messages. No other player's result, digest, raw prompt, or internal SQL diagnostic is exposed. Existing database constraints and rolling caps are unchanged. A confirmed eligible choice is retained locally on this device for up to 30 days (versioned and expires, no date of birth); prior affirmative session value is migrated once. Settings allows reset, and account deletion clears it. The initial eligibility step and server-side checks remain required; provider disclosure remains adjacent to the simple confirm button.
