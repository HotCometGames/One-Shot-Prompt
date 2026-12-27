# One Shot Prompt — Product and Technical Design

**Working title:** One Shot Prompt (not checked for trademark or domain availability)  
**Version:** 0.4 — December 26, 2026  
**Status:** Frontend prototype phase. Start with browser-local demonstration data, one-shot generation simulation and mock account claiming. No AI, database or Google integration in this phase. Hugging Face inference is the planned production approach, not yet validated under live traffic.

## 1. Product concept

One Shot Prompt is a daily competitive creativity game. Every day, all players receive the same challenge, the same AI model, and one opportunity to write a prompt that generates a small interactive website, game, simulation, or visual experiment. The fun comes from working within the model's limitations, competing with other players, and discovering surprising results.

The product should feel like a daily game and a community gallery, not an expensive general-purpose AI website builder.

**Tagline:** One challenge. One prompt. Make it count.

### Core principles

- One generation per daily challenge, not one conversation with an AI.
- Same model, system prompt, token limits, and generation settings for every ranked entry that day.
- Generated projects are small, portable HTML documents that run in the viewer's browser.
- Anyone can discover and play public projects and complete their first challenge without creating an account. Offer account creation only after the player sees what they made, unless they voluntarily sign in earlier.
- Players can participate without a separate AI account when anonymous inference is available.
- No paid advantage in the main competition.
- Cost growth should be driven mainly by storage, metadata and traffic, not an uncapped AI bill.

## 2. Daily gameplay

### Challenges

A new challenge opens at 00:00 UTC and closes 24 hours later. Display a localized countdown on the home page. Keep previous challenges accessible through Explore, project links and player profiles; do not add an Archive navigation tab.

Examples:

- Build a game where gravity changes direction.
- Create the world's most inconvenient calculator.
- Make a surprisingly satisfying interactive animation.
- Design a tiny virtual ecosystem.
- Build an original puzzle controlled with one button.
- Create a moving city using only geometric shapes.

Challenges should be broad enough for creative interpretations but feasible within a small HTML document. Administrators should curate and schedule challenges in advance; no daily AI call is necessary. Sponsor challenges follow the same rules as normal challenges.

### Player flow

1. Open the current challenge and read its rules.
2. Write a prompt in a single text area. Show a character count, the generation constraints, and a clear warning that submission consumes the player's one shot.
3. Confirm the prompt. Freeze the submitted prompt and generation settings.
4. Show queue and generation progress, with clear distinction between waiting for a GPU and generating.
5. Receive the result in an isolated interactive preview.
6. Add a title (up to 60 characters), a short description (up to 240 characters), and up to five optional tags directly below the result. These are metadata, not AI-generated code edits. Preserve the draft before initiating sign-in.
7. If the player is a guest, show a contextual account prompt: **Save your project** — "Keep your creation, track its ranking, and see all your past projects." Provide **Continue with Google** and a quieter **Not now** option. Do not display this prompt before the result and metadata are ready.
8. After Google sign-in, automatically establish a One Shot Prompt session, claim the completed guest project and restore the preview and metadata. Do not make the user re-enter anything or sign in a second time. Existing signed-in players skip the account prompt.
9. Choose whether to publish and whether to reveal the original prompt after voting closes. Warn users not to put personal information in prompts. Display Share once the validated project is published.
10. Share the project with friends via a public link, or open Explore to play and vote on competing creations.

A guest can complete the entire creation experience, subject to rate limits, with no Google, One Shot Prompt or Hugging Face sign-in. A free One Shot Prompt account is required to claim durable project history, publish to the ranked competition or cast votes. Google sign-in is for One Shot Prompt identity only; it does not give the app access to Gemini credits or change anonymous Hugging Face inference. Guests who decline account creation can still play their temporary preview and return to claim it before expiration. No permanent public link or ranking is promised until publication.

### Guest-to-account conversion and project claiming

- On the first visit, assign a random, signed guest session identifier. Associate the attempt and temporary result with that session; never require an email address before generating.
- After generation and metadata entry, offer Google sign-in inline below the preview. Keep a persistent, unobtrusive **Sign in** action in the site header for returning users. Use the same **Continue with Google** flow for registration and sign-in, without a separate registration form.
- Before leaving the page for authorization, persist the verified attempt reference, metadata and return destination against the guest session. Bind the authorization transaction to that session using the provider-supported CSRF and nonce/state protections. Do not place raw HTML, prompts or sensitive tokens in redirect URLs.
- The trusted backend verifies the Google identity token, including issuer, audience, expiry and applicable nonce/CSRF checks. Find or create the One Shot Prompt user by the stable Google subject identifier, not the email address alone. Request only the identity information needed; do not request Gemini, Drive or other unrelated permissions.
- On successful authentication, create the app session immediately and claim the eligible guest result exactly once in a database transaction. Transfer the attempt and verified HTML reference, title, description and tags without regenerating. Restore the Today page and show that the result is saved under the account; offer publishing and sharing separately. Use a generated or user-selected pseudonymous handle; never display the user's Google email publicly.
- Retain a secure, HttpOnly, SameSite app session cookie with an appropriate expiration, session rotation and sign-out/revocation support. Returning visitors with a valid session are already signed in. Google may still require account selection or authorization when the session is absent; silent login cannot be guaranteed.
- Enforce the single daily ranked attempt across guest and account identities. Claiming does not reset the one-shot counter. If the Google account has already used its shot, do not overwrite its original entry or allow a second ranked result. Explain the conflict and retain the guest preview temporarily as unranked. A claim must be authorized by possession of the original guest session, not merely knowledge of an attempt ID. Handle double-clicks, reloads, canceled authorization and replayed claims safely.
- If the player dismisses or cancels sign-in, keep their work and metadata available in the guest session until its disclosed expiration. Let them retry sign-in later. Do not repeatedly interrupt their preview or imply their ranking is saved when it is not.

If the model produces an incomplete or disappointing result, it is still the player's attempt. There is no regenerate or code-edit button. Only confirmed infrastructure failures before a result or GPU generation starts are eligible for a limited retry; ambiguous starts must not automatically issue another generation.

## 3. AI architecture and generation limits

### Initial inference provider

Use a dedicated Hugging Face Gradio Space running ZeroGPU, initially with Qwen2.5-Coder-1.5B-Instruct or a similarly small, permissively licensed code-capable model that passes testing. Qwen's model card lists Apache 2.0 licensing. Do not silently change model weights or settings during a ranked day's challenge.

A player sends a generation request directly from the browser to the public Space without a Hugging Face token. The Space requests a GPU, generates the result, and returns HTML. The game backend handles authentication, tickets, metadata, storage and votes; it does not invoke a paid AI API on the player's behalf.

ZeroGPU anonymous access is offered with a nominal two-minute daily GPU quota and lower queue priority, but anonymous requests use a restricted shared pool. No guaranteed per-visitor allocation, service level, unlimited traffic, or production approval should be assumed. Eligible accounts can host free Spaces subject to provider conditions. Confirm intended public-scale use with Hugging Face and benchmark anonymous demand before a public launch.

### Proposed production limits

| Setting | Initial target |
| --- | --- |
| User prompt | 1,500 characters |
| Total model input | 1,024 tokens, including system prompt and challenge |
| Model output | Up to 4,000 new tokens |
| Maximum stored HTML | 32 KiB (32,768 UTF-8 bytes), uncompressed |
| Target GPU usage | Ideally 20–60 seconds |
| Cooperative generation deadline | 80 seconds |
| Maximum GPU allocation | 100 seconds, default 1× GPU size |
| Attempts | 1 ranked generation per player per challenge |
| Output format | One self-contained HTML file with inline CSS and JavaScript |
| External assets/dependencies | No remote imports, network calls, or external resources |

These are proposed revised targets, not measured performance. The existing prototype used 1,200 output tokens, 16 KiB and a 45-second allocation; update and benchmark it before adopting the larger limits. The model can stop on token, time, or natural completion, whichever occurs first. A token is not a character; enforce byte size separately.

The generation service, not the web UI, must enforce all parameters. Validate the complete tokenized input before GPU allocation. The model receives the immutable daily challenge, system instructions and player prompt. Players cannot change generation settings or output budgets.

Use a prompt such as: "Generate one original compact, self-contained HTML5 document with inline CSS and JavaScript, respecting the challenge and prompt. Prioritize a functional interactive experience. Use no external assets, network access, account collection, imports or unsafe content. Return only the complete document."

If a response exceeds the byte limit, is truncated, violates format or policy, do not publish it. Do not ask the model to repair it in a hidden second generation.

### Request integrity

A browser-direct inference architecture still needs a small trusted control plane.

- Backend creates a short-lived, signed, single-use attempt ticket tied to the challenge, prompt hash and guest/account ID.
- Space validates the signature and atomically redeems the ticket through the backend before requesting GPU time. A nonce can be redeemed only once; model configuration comes from trusted challenge data.
- The Space returns the output and signs its digest and attempt ID. The backend verifies the digest and ticket association when a result is published. Prefer a verified server-to-server completion notification where practical.
- Keep signing keys in environment secrets, never in the public Space repository or frontend.
- The attempt record is reserved before submission, consumed when generation starts, and completed or failed afterward. Enforce unique account/challenge records transactionally.
- Bind guest identities to random signed cookies, apply reasonable request limits and bot checks, and reconcile guest attempts when an account claims them. Guest limits are best-effort and cannot eliminate multi-accounting.
- Track a bounded global queue, throttles, cooldowns, and a switch to pause submissions if capacity is exhausted. Browsing remains available.
- Accept no arbitrary uploaded HTML as an official AI-verified competition entry.

The Space should not ship with an unrestricted public generation endpoint that bypasses these checks. The current prototype is an inference-only test and does not implement this production control plane.

## 4. Site information architecture and visual design

### Visual direction — a handcrafted daily game

Use Krillion (https://krillion.io/) as a reference for the feeling of a small, memorable daily web game, not as an interface or asset template. One Shot Prompt should have its own visual identity, layout, typography, icons, and artwork. Avoid copying Krillion's ocean theme, illustrations, branding, specific screen compositions, or interactions.

The desired feeling is playful, deliberate, editorial, and tactile. It should look like someone designed a game, not like an AI-generated SaaS landing page.

- Flat, solid colors only for the surrounding interface; no gradient backgrounds, glowing gradients, glassmorphism, excessive shadows or floating decorative pills.
- Suggested original palette: deep ink navy (#172330), warm off-white (#F5F0E6), muted teal (#397D79), and a single warm amber accent (#F2B84B). Use color sparingly; project content provides the visual variety. Final palette is adjustable.
- Strong, characterful display typography combined with a highly readable body typeface. Use an original wordmark and a small, cohesive icon set; restrained outline illustrations or geometric accents are acceptable when they help explain a state.
- Tactile controls with visible borders, slight corner rounding, subtle pressed states, clear hover/focus feedback and little or no shadow. Avoid the standard SaaS dashboard with nested translucent cards.
- Keep a compact centered content column on Today, using more horizontal room on Explore. Hierarchy comes from spacing, scale, type and solid color rather than decorative wrappers.
- Use brief, purposeful animation during queued/generating/completion states, respect reduced-motion preferences and avoid autoplaying project previews in lists.
- Responsive, keyboard-accessible controls, good contrast and a polished mobile layout. No clutter, redundant slogans or unnecessary explanatory copy.

### Exactly three primary tabs

**Today · Explore · Profile**

Today is the default route, not a landing page or onboarding screen. Explore contains all voting, discovery and leaderboards. Profile contains the player's project history, including rankings. There is no separate Leaderboard, Archive, settings or other top-level tab. Settings can be reached from Profile, previous challenges from Explore's date/filter controls or project links, and a public shared project is a deep link into the Explore experience.

### Today — main page (/)

The first screen should be instantly playable:

- Compact header with the original One Shot Prompt wordmark and the three tabs. Include an unobtrusive **Sign in** action at the right when signed out, or a small account/avatar control when signed in; neither is another primary tab.
- Daily challenge title and short description, with a small challenge number/date and time remaining.
- One large, clearly labeled prompt text box, its character counter, and a prominent Generate button.
- A short notice that this is the player's single attempt for that day's challenge. No separate welcome page, walkthrough carousel, sample project feed or large hero illustration should compete with the prompt.

Page states:

1. **Ready:** Show today's challenge and editable prompt. Confirm the single attempt before sending it.
2. **Loading:** Replace the active form with a simple progress/status display in the same content area. Distinguish queueing from active generation; retain the submitted prompt and prevent duplicate requests. No fake percentage if the provider does not report real progress.
3. **Result:** Replace the prompt editor with the generated HTML rendered directly in a large, sandboxed playable viewport. Provide restart/fullscreen controls. The result is the focus, not a code editor or a separate result page.
4. **Project details:** Immediately below the preview, provide a compact title input, short description input and tag chips/input (up to five short, normalized tags). No re-prompt or edit-code action. Preserve these fields if the user leaves for Google sign-in.
5. **Save and publish:** After the details are ready, a guest sees the contextual Save your project panel with Continue with Google and Not now. Successful sign-in automatically returns to the same result and claims it; signed-in users skip this step. Show Publish / Share actions and make the stable share link available after validated publication.
6. **Returning player:** Reload their completed result and share controls instead of revealing another generation button. Display a clear recoverable state for genuine infrastructure failures and a consumed-shot state for unsuccessful model responses.

Keep the main experience uncluttered. No advertisements inside the prompt editor, loading state or result preview.

### Explore (/explore) — voting and discovery

Explore is one scrolling page, with the following sections in this order:

1. **Today's leaderboard** — a compact ranked list of the current challenge's highest-liked projects. Show rank, title, creator, tags and like count. Initially show the top 10, with a "See more" control in the same page if needed. Clearly label provisional versus final positions; when the previous day's vote window is still open, a small date selector can access it without creating another tab.
2. **Project feed** — a single discovery feed mixing recent and trending projects, with an optional compact Recent / Trending sort control and tag filters. Interesting or underexposed new entries should receive a rotation of visibility. Each card shows title, handle, tags, likes, play count and a Play action. Visitors can open a lightweight inline expanded view or project detail, play the HTML and cast a like. Voting must be easy to use without leaving Explore.
3. **All-time leaderboard** — the highest-liked public projects across every challenge date. Show the same rank row format, lifetime likes, date and title. This ranks individual projects, not creators.

Users may browse and play without signing in; signing in to the game is required to cast a verified vote. Put an explicit like control on the project cards and in the playable detail view; votes update counts and ranking after caching delay. Avoid running all HTML in the feed simultaneously. Only mount an isolated playable canvas when explicitly opened. Use cursor pagination/load more for larger lists, and choose an inexpensive category- or tag-based flat project tile until small thumbnails are justified.

All rankings and feed filters live within Explore. The page may include anchor jumps to its sections, but there must not be additional top-level pages in the primary navigation.

### Public project (/p/{slug}) — shareable Explore detail

A standalone deep link leads directly to a playable project while keeping the Explore tab active. It is the same voting/play experience as an expanded item within Explore; not a fourth tab.

- Project title, creator handle, challenge date and tags.
- Large sandboxed HTML viewport with Start, Restart and Fullscreen controls.
- Like action, valid play count, Share and Report. Guest visitors can play immediately and sign in only when they want to vote.
- Optional original prompt, after the voting window and only with creator consent.
- A straightforward "Play today's challenge" action so shared links bring new participants into the game.

Keep the project itself prominent and the site branding recognizable. Avoid displaying the raw code by default; public HTML is technically inspectable.

### Profile (/profile and /u/{handle})

The Profile tab is the player's personal project collection, not an analytics dashboard. Show a pseudonymous handle and a chronological list/grid of their past projects, including today's result when available.

Each project entry contains:

- Title, short description, challenge date and tags.
- **Lifetime likes** (verified total from the same vote data as Explore).
- **Daily rank** for its own original challenge, shown as e.g. #7 of 142; provisional while its voting window is open, finalized afterward.
- **All-time project rank**, shown as e.g. #438 overall, derived from the current lifetime likes across public projects. This rank can change as other projects receive likes.
- Play and Share actions, with owner controls for changing title/description/tags or unpublishing/deleting where allowed; never modify the generated HTML.

When signed out, Profile shows a simple explanation of project history and rankings with a Continue with Google action, not a forced login overlay. A signed-in player sees the project claimed from their guest session immediately, plus their previous projects.

Private or unpublished results should appear only to the owner, marked unranked. Public visitors see only published, eligible projects. Account settings are available from this page. Never expose email, precise location, or private account details.

### Admin (private, not a tab)

Schedule challenges, view generation errors and quota metrics, manage moderation reports, freeze suspicious rankings, feature projects and control the global inference pause. Require privileged access and audit administrative actions.

## 5. Sharing and growth loop

Each project receives a stable random public ID and readable slug, e.g. `/p/gravity-chaos-k7x9`. Do not expose email addresses or use sequential IDs that reveal private data.

The share action supports:

- Native mobile/desktop share sheet where available.
- Copy link.
- Lightweight downloadable result card showing project title, daily prompt, One Shot Prompt branding and a short URL.
- Optional prewritten share text, e.g. "I had one prompt to make a gravity game. Here's what the AI built. Can you do better?"
- Open Graph title, description and a reusable branded social preview so links look good on messaging platforms without expensive per-share generation.

No AI call occurs when sharing, opening or playing a published project. The project page serves metadata and the browser fetches the stored file.

Growth loop: Create as guest → Name and describe → Save/claim with Google → Publish → Share → Friends play and vote → Friends discover today's challenge → New creations. Measure share clicks, referred visitors, challenge starts and conversion to creators. Do not require invitations, contacts access or other social actions to unlock a generation.

## 6. Voting and fair discovery

### MVP voting rules

Use simple likes: one verified vote per signed-in game account per public project. Players may like multiple different projects, but cannot vote for their own. The same like control appears in Explore and the shareable Explore project detail. Clicking again removes their current lifetime vote.

- Creating opens for 24 hours.
- Daily competition voting opens on publication and closes 24 hours after the submission deadline, allowing late creators some exposure.
- Freeze each day's final ranking at that deadline. Players may still like or unlike older projects; subsequent changes affect lifetime likes and the all-time project leaderboard, never the frozen daily result.
- Rank eligible individual projects by verified unique likes, with deterministic tie-breaking (most valid unique plays, then earlier publication; or award a shared rank if identical).
- All-time ranking uses current lifetime verified likes across all eligible published projects, not creator wins. Store/cache the all-time ordering and make the same rank visible on Profile.
- Profile daily ranks come from the corresponding live ranking while voting is open and the final daily snapshot afterward.
- Views and plays are not themselves votes. Avoid ranking by raw views; creators with larger followings would dominate.
- Keep an immutable final ranking snapshot. Clearly label interim positions.

A meaningful view/play is counted by the trusted parent site when someone explicitly starts or interacts with the project, with a reasonable deduplication window. Do not trust counters reported from generated JS. Never claim guest counts are perfectly unique.

### Trending and underexposure

Maintain trending and recent ordering within a single Explore project feed; official daily winners and the all-time list still use verified likes. For a first implementation, rank trending by recent likes decayed by age, with a valid-play signal and a minimum sample size. Blend in a rotation of new projects so an early lead is not permanently amplified.

Use an indexed sampling query or precomputed candidate list to rotate underexposed submissions into the feed. Do not use paid placement, AI judging, or personalized profiling of minors in official rankings. Curated sponsored entries are visibly labeled and never secretly promoted in official rankings.

### Anti-abuse

Create an enforced unique database key on (account_id, project_id) for votes. Process mutations idempotently and atomically. Use reasonable per-account and per-network rate limits, account verification and moderation review for suspicious surges. Never rely exclusively on IPs; legitimate users may share networks. Use minimal data, short retention, and no invasive device fingerprinting. Provide report and appeal paths. Hold disputed rankings before finalization.

## 7. Storage and hosting architecture

### Separation of concerns

| Layer | Recommended approach |
| --- | --- |
| Frontend | React, Vite and TypeScript; static hosting/CDN |
| Trusted API | Lightweight serverless functions; no GPUs |
| Data | SQL database with indexes, transactions and unique constraints |
| AI | Hugging Face ZeroGPU Space |
| Generated files | S3-compatible private object storage; eligible provider with affordable read and egress rates |
| Delivery | Cached project metadata and an isolated content origin |
| Authentication | Hosted or well-maintained OAuth/email login, when eligible |
| Moderation | Server-side validation, safe policy checks, reports and human review |

Cloudflare R2 and D1 are useful pricing benchmarks for the eventual stack. Verify service eligibility, audience terms and current plans before selecting any provider; do not rely on an ineligible account or bypass provider restrictions. Cloudflare has announced updated terms effective January 15, 2027, so current eligibility must be reconfirmed. Keep the storage API adapter portable rather than hardwiring one provider.

### What to store

For each published project, one immutable validated HTML object:

`projects/{challenge_id}/{project_id}/{sha256}.html`

The database stores project title, short description, normalized tags, other metadata, attempt state, object key and digest, not the full HTML. Store prompts privately until the owner opts into public reveal. No per-project hosting deployments, containers, databases or AI processes are necessary. Do not persist every intermediate generation or unclaimed guest output indefinitely.

Recommended retention:

- Unclaimed guest preview and draft metadata: temporary with a disclosed short expiration, e.g. 24 hours. Preserve it across sign-in and transfer the existing object reference on claim rather than storing a redundant copy. Expire abandoned guest sessions and draft metadata. Claimed private projects are visible only to the owner and subject to the documented account storage policy.
- Published project: retain while public, subject to policy and storage budget.
- Deleted or moderated project: revoke serving access promptly, remove the object and invalidate cached responses according to a documented retention policy.
- Avoid permanent raw IP logs; retain limited abuse and operational records only as necessary.

Reserve a capped object key; a trusted backend validates actual uploaded byte size, digest and HTML checks before publication. Do not allow clients to overwrite other creators' projects. Failed storage writes roll back publication or leave a recoverable pending state. Deduplicate immutable objects where safe without mixing ownership.

### Storage forecast

For 32 KiB per project (maximum, without compression):

| Total saved projects | Maximum HTML storage |
| ---: | ---: |
| 10,000 | 0.328 GB |
| 100,000 | 3.277 GB |
| 300,000 | 9.830 GB |
| 1,000,000 | 32.768 GB |

Storage grows cumulatively: 1,000 published projects daily for 30 days is ~0.98 GB of new files; 10,000/day is ~9.83 GB per 30 days. Metadata, optional images and requests are extra. Apply gzip/Brotli on transfer if supported. Add thumbnails only after measuring need; 50 KiB of imagery per project would exceed the HTML budget, so use shared branded tiles at launch.

As a reference, R2 Standard storage has a 10 GB-month monthly free allowance, 1 million Class A operations and 10 million Class B operations, with no egress charges. A GB-month is time-weighted storage; free-tier eligibility is not a permanent archive capacity promise. D1 lists 5 GB total free storage, 5 million rows read and 100,000 rows written daily, subject to plan limits. Cache public pages and use indexes to stay within those limits; a million views each creating a database write would be a bad design.

At scale, sample and batch play counters, cache leaderboard snapshots, paginate, and serve object bytes through CDN caching. Design hard daily storage and request budgets, alerts and graceful degradation. Stop accepting new paid-capacity submissions if budgets are exceeded; do not remove existing projects merely because the AI is unavailable.

## 8. Security, privacy and moderation

Generated HTML is untrusted executable content. The project page and gallery must not execute it in the same origin as accounts or voting.

- Serve projects on a dedicated content origin without application cookies or credentials, inside a sandboxed iframe allowing scripts only where needed. Do not permit same-origin privileges, popups, forms, downloads or top navigation.
- Enforce a restrictive CSP at the content origin, for example default-deny resources, inline script and inline style only as required, no external network requests, no remote fonts, objects, workers or embedded frames, and controlled frame ancestors. Restrict navigation as far as supported; validate URLs and block prohibited elements. Do not treat HTML parsing as a complete security boundary.
- Keep generated output away from main-page HTML, storage credentials, voting endpoints and account tokens. Verify iframe message origin/source and schema; grant no sensitive commands.
- Use sensible rendering resource limits, stop/unmount inactive previews, handle context loss and runaway scripts, and never autoplay a grid. A sandbox does not guarantee protection from excessive CPU use.
- Moderate prompts, project output, titles, descriptions and usernames before public visibility. Prohibit inappropriate sexual or violent material, harassment, dangerous challenges, impersonation, phishing and malware. Add flagging, removal, appeal and review controls. Do not collect sensitive information or ask users to put it into model prompts.
- Store only necessary account and operational data. Use pseudonymous profiles, privacy-respecting analytics, clear attribution and deletion options. No DMs or public comments in MVP.
- Do not sell personal data, target minors with ads or solicit risky content. Review applicable obligations and provider/model terms before public launch.

## 9. Database design

| Table | Essential fields |
| --- | --- |
| users | id, handle, created_at, status |
| auth_identities | user_id, provider, provider_subject, created_at; unique(provider, provider_subject) |
| guest_sessions | id, created_at, expires_at, claimed_by nullable |
| guest_drafts | attempt_id unique, guest_session_id, verified_object_key, title, description, tags, expires_at |
| challenges | id, date_utc, title, description, submit_deadline, vote_deadline, model_config_id, status |
| model_configs | id, provider, model_revision, system_prompt_version, token/time/size limits |
| attempts | id, challenge_id, subject_id, account_id nullable, prompt_hash, status, nonce, expires_at, signed_result_hash, metrics |
| projects | id, slug, challenge_id, attempt_id unique, author_id, title, description, object_key, size_bytes, digest, visibility, moderation_status, published_at |
| project_tags | project_id, normalized_tag; unique(project_id, normalized_tag) |
| prompts | attempt_id, prompt_text, reveal_consent, reveal_after, retention_until |
| votes | project_id, account_id, created_at; unique(project_id, account_id) |
| project_stats | project_id, lifetime_verified_likes, valid_plays, recent_likes, updated_at |
| leaderboard_snapshots | challenge_id, project_id, daily_rank, likes_at_close, plays_at_close, finalized_at |
| all_time_rank_cache | project_id, rank, lifetime_verified_likes, computed_at |
| reports | id, project_id, reporter_id nullable, reason, status, created_at |
| sponsors | id, approved_display_name, campaign_id, dates, label |
| daily_usage | day, requests, successes, failures, total_gpu_seconds, html_bytes |

Index challenge/status/published_at for Explore, normalized_tag for filtering, challenge/lifetime_verified_likes and lifetime_verified_likes for live daily and all-time ranks, author_id for profile, and attempt subject/challenge for daily restrictions. The canonical vote table is the source of truth; aggregate counts are derived and periodically reconciled.

### Minimal API contract

- GET /api/challenges/today
- GET /api/session (current account or guest state)
- POST /api/auth/google (verify provider identity, create or find account and establish session)
- POST /api/auth/logout (revoke app session)
- PUT /api/attempts/{id}/draft (guest-authorized metadata and verified result reference)
- POST /api/attempts/{id}/claim (authenticated, guest-bound, transactional/idempotent)
- POST /api/attempts (reserve ticket; submit prompt)
- POST /api/attempts/{id}/redeem (Space-only authenticated)
- POST /api/attempts/{id}/complete (verified Space result attestation)
- POST /api/projects (publish successful verified result)
- GET /api/projects/{slug}
- GET /api/explore?sort=&challenge=&tag=&cursor=
- PUT /api/projects/{id}/vote and DELETE /api/projects/{id}/vote
- POST /api/projects/{id}/play (deduplicated)
- GET /api/leaderboards/{challenge}
- GET /api/leaderboards/all-time
- GET /api/profile/{handle}/projects (owner/public visibility, daily rank and all-time rank)
- PATCH /api/projects/{id}/metadata (title, description and tags only)
- POST /api/reports
- DELETE /api/projects/{id} (owner or authorized moderator)

Return explicit error states for consumed attempts, capacity unavailable, validation failures, and closed challenges. Avoid forwarding raw provider errors containing private data.

## 10. Monetization

One Shot Prompt should be free for the main daily challenge. Avoid charging for extra competitive attempts, better models for ranked entries, additional votes or ranking boosts. Monetization must not compromise fairness.

### Primary: sponsored challenges and inference partnerships

Approach AI inference providers and developer-tool companies with a sponsor package that can fund their model's compute or a block of One Shot Prompt operating costs. The sponsor receives an approved logo, clearly labeled placement on the challenge and results pages, and an optional themed challenge. A recurring credit or committed capacity agreement is preferable to relying indefinitely on a free tier.

Sample package concepts (illustrative asking prices, not market quotes or guaranteed revenue):

| Package | What it includes | Initial test price |
| --- | --- | ---: |
| Daily challenge sponsor | Labeled logo/link, themed challenge, aggregate recap | $100–$250 |
| Weekly presenting sponsor | Seven days of clearly labeled placement, aggregate recap | $500–$1,000 |
| Inference partner | Provider credit/capacity plus attribution | In-kind or negotiated |
| Private educational event | Separate challenge room, host dashboard, event support | $100–$300/event pilot |

With your experience securing Neighborhood Hacks sponsors, this is the most natural early revenue experiment. Validate the offer with actual traffic first. Sponsor metrics should be aggregate (views, participation, accepted projects, link clicks); never provide identifiable player data or promise inflated impressions. Use vetted, age-appropriate sponsors only, no gambling, alcohol, nicotine or other adult-restricted promotions.

### Secondary: cosmetic supporter plan

After the daily gameplay works, test an optional ~$3–$5/month supporter tier (hypothesis, not launch requirement) with:

- Profile themes and cosmetic badges.
- Additional private portfolio organization or saved collections, subject to size limits.
- Custom result-card styles.
- Optional ad-free experience if ads are introduced.

No extra competitive generation, votes, score or model quality. Do not add randomized paid rewards, paid entry prize mechanics, manipulative countdowns or recurring upsells aimed at minors. Clear cancellation and any necessary consent or account eligibility should be handled appropriately.

### Later: events and education

Offer hosted private challenge rooms for hackathons, clubs or schools. Participants compete under the same model constraints. Event organizers pay for configuration, moderation, export and a dedicated leaderboard; do not promise unlimited AI generation unless inference capacity is contracted.

### Later: contextual ads

Consider a limited, clearly labeled contextual ad placement in the Explore feed, never inside a generated project, prompt submission or voting control. Use only permissible age-appropriate advertisers and eligible services; no behavioral targeting of minors. Direct sponsorship is preferable to dependency on automated advertising networks.

### Revenue and cost experiments

For planning only: one $150 sponsor per week would produce ~$600 gross in a four-week period if all four sponsorships sell. With $4/month supporters, 100 paying users would produce $400 gross before fees and refunds. These are hypothetical, not forecasts. Track gross revenue, sponsor renewal, actual platform costs, moderation labor and serving costs separately.

On a successful free MVP, prioritize sponsored compute, then add optional paid cosmetics only when users are returning regularly. Do not spend money on paid AI fallback until there is a verified budget and an eligible provider suitable for the intended audience.

## 11. MVP build order and success metrics

### Phase 1 — inference validation

- Deploy the eligible test Space and update the prototype to test both 1,200-token/45-second and 4,000-token/100-second settings.
- Use representative challenges and 20–30 test prompts. Record anonymous success rate, GPU time, queue delay, result quality, byte size and failed/truncated outputs.
- Test with modest concurrent traffic only within provider terms. Confirm anonymous allocation behavior and acceptable production use.
- Suggested launch gates: most outputs are functional (initial target ≥80% on the test set), no accepted file above 32 KiB, hard deadline never configured above 100 seconds, and queue failures are displayed correctly. These are provisional thresholds, not observed results.

### Phase 2 — playable web MVP

- Implement Today with anonymous guest sessions, attempt tickets and result validation. Add Google sign-in, durable account sessions, secure restoration of the guest draft, and transactional one-time claim with daily attempt conflict handling.
- Build the Today page with in-place loading, sandboxed result, title/description/tags, contextual post-result account prompt, and publish/share controls.
- Add SQL tables, object storage and cached metadata.
- Build Explore as one page with today’s leaderboard, recent/trending voting feed, and all-time project leaderboard. Build Profile with past projects, likes, both ranks and owner controls.
- Put in moderation, privacy controls, deletion and budget controls before a public launch.

### Phase 3 — community and growth

Refine creator profiles, share cards, rotating discovery, creator history and lightweight analytics. Run a small invite-only pilot to find bugs and improve challenge design.

### Phase 4 — monetize and scale

Pilot sponsor packages, evaluate supporter cosmetics and contracted capacity. Add a provider adapter if ZeroGPU is insufficient, but do not quietly switch models within a ranked competition. Preserve always-available public past projects and show a clear capacity-unavailable state.

### Metrics

- Challenge visits → prompt starts → confirmed generations → valid results → completed metadata → Google account claims → published projects. Track sign-in completion and claim failures without storing unnecessary personal information.
- Generation success rate, p50/p95 queue delay and GPU time, file size distribution.
- Daily and weekly creator retention (without pressure-based engagement tactics).
- Plays per project, votes per play, distribution of exposure across creators.
- Shares per published project and referred visitor-to-creator conversion.
- Storage growth, read/write requests, monthly infrastructure spending and sponsor revenue.
- Reports, moderation response time, suspicious voting clusters.

## 12. Decisions and open questions

**Decided for now:** daily one-shot format; Hugging Face ZeroGPU trial; tiny coding model; self-contained HTML; browser execution; free core challenge; direct sharing; exactly three primary tabs (Today, Explore, Profile); voting, daily and all-time project leaderboards in Explore; title, description and tags on generated results; guest-first generation with Google account creation offered only after the completed project and its metadata, automatic app login and one-time result claiming, plus an always-available sign-in action; past project likes and both ranks on Profile; handcrafted, flat, Krillion-inspired game feel with a distinct original identity.

**Recommended decisions in this document:** One Shot Prompt as working name; 32 KiB/4,000-token/100-second target; UTC reset; free One Shot Prompt account for voting and ranked publication; likes as official competition score; one extra day of daily voting followed by continuing lifetime likes; suggested original flat palette; private object storage + SQL metadata; sponsor-first monetization.

**Still needs validation:** model quality and actual generation speed; availability and suitability of anonymous ZeroGPU at production traffic; eligible hosting/storage/account providers; moderation workload; rate limits and operating budget; sponsor interest; branding and final name. The product has not been deployed and no commercial arrangements have been secured.

## Sources and reference documentation

Pricing and provider capabilities are subject to change; referenced as of December 26, 2026.

- Hugging Face ZeroGPU usage, quota, and runtime: https://huggingface.co/docs/hub/spaces-zerogpu
- Hugging Face Gradio Spaces API and anonymous shared allocation: https://huggingface.co/docs/hub/spaces-api-endpoints
- Qwen2.5-Coder-1.5B-Instruct model card and license: https://huggingface.co/Qwen/Qwen2.5-Coder-1.5B-Instruct
- Transformers generation parameters: https://huggingface.co/docs/transformers/main_classes/text_generation
- R2 storage pricing benchmark: https://developers.cloudflare.com/r2/pricing/
- D1 database pricing benchmark: https://developers.cloudflare.com/d1/platform/pricing/
- Cloudflare upcoming agreement (effective January 15, 2027): https://www.cloudflare.com/terms-update/
- Krillion (high-level daily game design reference only): https://krillion.io/
- MDN iframe sandbox guidance: https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe
