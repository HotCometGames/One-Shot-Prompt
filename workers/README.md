# Staging-only Git integration

These are independent **staging** Workers, not the published game or its main
branch. Cloudflare Workers Builds calls its selected deploy branch the
"production branch"; set it to `development/comet-live-integration` **for
both of these staging Worker projects only**. Never connect main or the
production game to these configurations.

| Setting | API | Content |
|---|---|---|
| Worker name | one-shot-prompt-staging-api | one-shot-prompt-staging-content |
| Git integration root | workers/staging-api | workers/staging-content |
| Build command | blank | blank |
| Deploy command | npx --yes wrangler@4.177.0 deploy | npx --yes wrangler@4.177.0 deploy |
| Preview builds | Disabled | Disabled |

The prebuilt, committed Worker bundle is shared. Wrangler reads the
root-specific config and relative entry point; no repository build step
is necessary. `workers_dev: true` preserves the intended staging host;
`preview_urls: false` disables version/preview URLs. Also disable Git Preview
Builds explicitly in the dashboard. Runtime origin/role gates reject
aliases and cross-role access even if an alias were accidentally enabled.

D1 binding and IDs are already in the configs. API has a unique staging
rate-limit namespace 72849131, 10 calls/60s per key and Cloudflare location.
This is an approximate abuse guard only, not the strict Groq quota; Supabase
enforces the hard generation budget. [Official binding documentation](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/).
If the Free account cannot deploy this binding, stop and report rather than
upgrade or enable paid resources.

All generation, Groq and maintenance flags are false; no cron triggers,
R2, paid plan, payment details or credentials are configured. Set required
runtime secrets in each staging Worker's Dashboard Settings, never in Git,
build variables, or frontend Pages: SUPABASE_SECRET_KEY for each, GUEST_SIGNING_SECRET for API only. The verified modern PUBLIC SUPABASE_PUBLISHABLE_KEY is configured in both Wrangler files. Provider
secrets are intentionally deferred. Existing runtime dashboard vars are
preserved by keep_vars; config-defined flags still must remain disabled.
Frontend mode and published game remain untouched.

Run these from the repository root for local config validation only:

```sh
npx --yes wrangler@4.177.0 deploy --dry-run --config workers/staging-api/wrangler.jsonc --outdir /tmp/one-shot-staging-api
npx --yes wrangler@4.177.0 deploy --dry-run --config workers/staging-content/wrangler.jsonc --outdir /tmp/one-shot-staging-content
```

Do not use actual deploy commands in a restricted environment; use the
authorized Cloudflare dashboard Git integration above. [Cloudflare Workers Builds configuration](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/).

## Initial staging deployment checkpoint

The staging D1 database and empty HTML schema have been provisioned. Both
staging Worker placeholders are connected to this development branch, with
separate build roots and Preview Builds off. The first Git build should
bundle the already-verified Worker without touching Pages or production.
Verify both build results, API `/health` foundation readiness, content
`/health` 404, API content route 404, and alternative host rejection before
configuring runtime secrets. Keep generation, Groq and maintenance disabled;
never enable billing. No runtime or frontend change is included here.
