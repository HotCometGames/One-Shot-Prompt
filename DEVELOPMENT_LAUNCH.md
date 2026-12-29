# Development branch launch checklist

This branch adds a real-service path but still defaults to the existing, explicitly
labeled demo. It does not modify the public GitHub Pages deployment, hosted
Supabase configuration, Cloudflare account, or Hugging Face account. Do not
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
   The three current migrations already exist; no new hosted migration was
   applied. Create a real, pinned model configuration and scheduled challenge
   after confirming the provider's model revision and tested limits. Do not
   seed fake ranked projects. Verify OAuth, RLS, real authenticated votes, and
   concurrent guest claim/attempt integrity before public launch.
2. Configure a private Cloudflare Worker and R2 bucket binding `HTML_BUCKET`.
   Set public project URL / publishable key, server-only secret key,
   random `GUEST_SIGNING_SECRET` and `INFERENCE_CALLBACK_SECRET` of at least
   32 characters, trusted `API_RATE_LIMITER` binding, `ALLOWED_ORIGINS` and
   separate HTTPS `CONTENT_ORIGIN`. Set the Worker on two distinct origins
   (one API, one approved isolated-content origin); app, API, and content must
   not share cookies. Review free-tier limits and hard spending restrictions.
   Do not enable R2 billing/paid Worker plan or add payment information without
   explicit approval. Worker does not invoke a paid model API.
3. Once eligible, deploy the contents of `hf-space/` to an approved free
   ZeroGPU Gradio Space. Set its private callback secret to match the Worker,
   game API origin, model name, exact revision. Configure Worker's trusted
   `HF_SPACE_ORIGIN` to its exact `https://...hf.space` origin.
   Validate model quality, costs, timing, anonymous Gradio API compatibility,
   rate limits, and the entire ticket/redeem/finish chain. The public Space
   accepts only a Worker-signed, prompt-bound, single-use attempt ticket.
   Client does not receive provider/server secret. Real generation must remain
   disabled until these checks pass.
4. Schedule trusted database maintenance, abandoned-attempt cleanup,
   reconciliation, and resilient R2 deletion-queue consumption. Establish
   daily allocation limits and abuse rules before opening a public beta;
   review R2 charges and stop conditions if near free quotas.
5. Provision a named moderator role for an approved operator, not all users.
   Moderator-only authenticated endpoints `GET /moderation/queue`,
   `GET /moderation/preview?projectId=...`, and
   `POST /moderation/decision` with a project ID and approved/rejected
   decision require a verified active moderator/admin. Review HTML in a
   sandboxed preview, never directly in the application DOM. Operator
   moderation UI and a documented review policy still need to be completed.
   Owners publish only after moderation; pending/rejected projects remain
   private. Ordinary players cannot approve themselves.
6. For a staging-only frontend set `mode:'live'`, exact Worker `apiUrl` and
   separate `contentOrigin` in `src/game-config.js`; set Worker
   `GENERATION_ENABLED=true` only after the provider, rate limiter, storage
   and actual daily challenge are verified. If a service is absent the app
   reports unavailability, does not invent projects or rankings, and
   does not consume a shot from an unconfigured Worker. Keep the production
   branch and public URL unchanged until approval.
7. Run a complete two-player staging exercise: guest generation, preserved
   draft, Google account claim, review, published isolated preview, share,
   authenticated second-player vote, reload, and one-shot rejection with
   concurrent requests. Test account deletion/reports and content moderation,
   no untrusted access to browser credentials or network, cleanup, and provider
   failure recovery before a public commercial launch.

## Local checks

```sh
npm ci
npm test
npm run supabase:test-schema
npm run dev
```

For optional browser smoke tests, install Playwright in your local development
environment and set CHROMIUM_PATH if necessary, then run
`node scripts/browser-smoke.mjs`. The test uses mocked external services;
it is not proof of a hosted OAuth login, Hugging Face GPU execution, R2 storage,
or Cloudflare deployment. These must be checked on the actual staging service.
