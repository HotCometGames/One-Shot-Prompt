# One Shot Prompt

A daily one-prompt creativity game, by Hot Comet Games. This is a static, dependency-free frontend prototype (not a production application).

## Run
```sh
npm run dev
```
Open http://localhost:5173. It can also be served by any static HTTP host, including a GitHub Pages project site. Hash-based navigation works without routing rewrites.

```sh
npm test
```

## Visual design
- Original retro AI terminal: VT323, green-on-black terminal, green bordered panels, six model-themed pixel mascots, scan lines and inference animation.
- Sound and animation settings are local; sound defaults off and system reduced-motion is respected. All characters and progress are decorative demo representations, not live model status.

## Prototype behavior
- Today: Start Prompt reveals the daily challenge, UTC countdown, prompt input with 1,500-character cap, confirmation, simulated loading, and a canned interactive HTML result; title/description/tags fields; one shot per UTC day on this browser.
- Explore: fictional demo accounts, playable projects, daily and all-time leaderboards, trending/recent sort, tag filtering, toggleable local likes and detail links.
- Profile: simulated account only; claim a guest result without losing metadata, publish locally, view previous projects and dynamic demo ranks, sign out.
- Local project links only work on the original browser. Seeded example projects are included on any copy of the site. Likes, views, published projects and sessions are browser-local and can be reset by clearing the site's local storage.
- No AI calls, paid API keys, database, Google OAuth, or remote analytics are used. The generation response is fixed and does not interpret the player's prompt. Daily demo challenge text is fixed; only its date advances.

## Integration plan
`src/services.js` exports an async service interface. Replace the local adapter with production HTTP implementations; UI imports only this interface. Keep `src/demo-data.js` and `src/projects.js` as fixtures.

| Mock method | Future integration |
| --- | --- |
| getChallenge | GET /api/challenges/today |
| getSession, signInDemo, signOut | Session endpoint, real Google Identity/OAuth, logout |
| getAttempt, recoverAttempt | Trusted persisted attempt status |
| generate | Reserve server-issued attempt ticket, call browser-direct inference, verify completion |
| saveDraft, publish | Authenticated draft / claim / publish endpoints, object storage |
| listProjects, getProject, getProfile | Paginated database-backed public metadata and owner collection |
| toggleLike, recordPlay | Authenticated idempotent votes, deduplicated play events |
| getHtml | Verified immutable HTML from dedicated content origin |

The current local adapter is intentionally not secure authentication or anti-abuse enforcement. Production must implement server-validated claims, tickets, moderation, vote integrity, rank snapshots and dedicated untrusted-content origin/CSP. The prototype isolates canned HTML using sandboxed iframes with no same-origin permission. Do not accept arbitrary HTML from local storage or put it into the app DOM.

See PRODUCT_DESIGN.md for the larger product and technical plan.
