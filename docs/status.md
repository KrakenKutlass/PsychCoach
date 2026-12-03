# Implementation status

Last verified: 2026-11-30.

## Working end-to-end (verified)

- Web app, all routes: `/`, `/pricing`, `/login`, `/register`, `/forgot-password`, `/reset-password`,
  `/dashboard`, `/scenarios`, `/scenarios/[id]`, `/session/[id]`, `/sessions`, `/sessions/[id]`,
  `/progress`, `/learn`, `/learn/[slug]`, `/settings`, `/billing`, `/privacy`, `/terms`.
- Guest access ("Continue as guest") on web and Android, with account linking on registration.
- Email/password auth (Better Auth): registration with 18+ attestation, login, logout, password reset
  (link printed to server console in dev), change password, account deletion, route protection;
  cookie sessions on web, bearer tokens on Android.
- Five fictional adult scenarios seeded from versioned JSON; filtering by approach, difficulty, issue,
  age band, communication style, learning objective.
- Text simulation with structured emotional state and progressive disclosure, persisted messages,
  idempotent retries, reconnection resync, single completion, single assessment job.
- Educational assessment with evidence verification; report + transcript + debrief; history; progress.
- Entitlements (Free/Premium), monthly session allowance, per-session message cap, premium scenario
  gating, basic vs detailed reports, progress trends gating.
- Stripe integration code: Checkout, Customer Portal, signature-verified idempotent webhooks
  (verified with Stripe's signed test payloads; not exercised against live Stripe test mode).
- Docker: `docker compose up --build` → PostgreSQL (healthy) → migrate+seed → web (healthy) on :3000.
  The Playwright journey passes against the container.
- Android: Expo app with all core screens; typecheck, unit tests and Hermes bundle pass;
  **a release APK was built locally** with `scripts/build-apk-local.sh`
  (`com.psycoach.app`, versionName 0.1.0, targetSdk 36, arm64-v8a, signed with the debug keystore).
  It was not installed on a physical device or emulator in this environment.

## Demo / mock behaviour (clearly labelled in the UI)

| Area | Without credentials | With credentials |
| --- | --- | --- |
| Simulated client | Offline rule-based simulator ("Demo simulator" badge) | `AI_TEXT_PROVIDER=openai\|anthropic` + key |
| Assessment | Rule-based assessor ("Demo feedback · rule-based") | Same provider, or `AI_ASSESSMENT_*` |
| Voice | Disabled with an explanatory message | `AI_VOICE_PROVIDER=openai-realtime` + key |
| Billing | "Demo mode" notices; checkout disabled | `STRIPE_*` (test mode) |
| Email | Reset link printed to console (dev only) | Implement transport in `server/email.ts` |

The OpenAI/Anthropic text adapters and the OpenAI Realtime voice adapter are implemented and unit-tested
against mocked HTTP only. **They have not been exercised against the live APIs in this build**; verify
request shapes and model names with real keys before launch.

## Incomplete / next steps

1. **Android live voice** — not implemented (needs `react-native-webrtc` and a development build).
   Permission flow and availability check exist; text mode is complete.
   A voice options appraisal and provider-neutral design is in `docs/voice-chat-options.md`
   (Phase 1, awaiting a decision before any prototype).
2. **Email delivery** — wire an SMTP/transactional email provider for password reset and add
   email verification.
3. **Distributed rate limiting** — in-memory limiter is per-container; move to Redis before scaling.
4. **Database RLS** — authorisation is enforced in the service layer (tested). Add PostgreSQL RLS
   policies as defence in depth.
5. **Background jobs** — assessments run in-process via `after()`; a durable queue would survive
   restarts (stale jobs are already reclaimable via `POST /assess`).
6. **Retention purge scheduling** — `pnpm retention:purge` exists; schedule it (cron/k8s CronJob).
7. **Release signing** — configure an upload keystore (EAS credentials or Gradle signing config).
8. **Legal/clinical review** — privacy notice and terms are placeholders; see `docs/safety-privacy.md`.
9. **Accessibility audit** — semantic HTML, focus styles, labels, reduced motion and non-colour
   status cues are implemented; a formal WCAG audit and screen-reader testing on Android are pending.
10. Content Security Policy header and monitoring/alerting.

## External services needed next

- AI provider account + API key (OpenAI or Anthropic) for realistic simulation and feedback.
- OpenAI Realtime access for voice.
- Stripe test account: secret key, a Premium monthly Price ID, webhook endpoint secret
  (`stripe listen --forward-to localhost:3000/api/billing/webhook` for local testing).
- Expo account (EAS Build) or a release keystore for signed Android builds.
- Email provider; hosting for PostgreSQL and the web container.
