# Architecture

```
            ┌─────────────────────┐        ┌─────────────────────┐
            │  Web (Next.js, RSC) │        │ Android (Expo / RN) │
            │  cookie session     │        │ bearer token in     │
            │                     │        │ SecureStore         │
            └──────────┬──────────┘        └──────────┬──────────┘
                       │  same REST contract (@psycoach/shared Zod schemas)
                       ▼                              ▼
            ┌──────────────────────────────────────────────────────┐
            │ Next.js route handlers  /api/*                       │
            │  requireUser → rateLimit → zod parse → service → DTO │
            ├──────────────────────────────────────────────────────┤
            │ server/ modules (framework-agnostic)                 │
            │  sessions · simulation · assessment · entitlements   │
            │  billing(stripe) · voice · ai providers · retention  │
            └───────┬──────────────────────┬───────────────┬───────┘
                    ▼                      ▼               ▼
              PostgreSQL (Prisma)    AI providers      Stripe
                                     (optional)        (optional)
```

The API lives inside the Next.js app to keep deployment to one container. Business logic is in
`apps/web/src/server/*` and only depends on Prisma and `@psycoach/shared`, so it can be extracted
into a separate service later without rewriting.

## Data model (prisma/schema.prisma)

| Model | Notes |
| --- | --- |
| `User` | Better Auth user (`displayName` ↔ Better Auth `name`), `over18Confirmed` |
| `AuthSession`, `Account`, `Verification` | Better Auth tables (password hash in `Account.password`, scrypt) |
| `UserProfile` | experience level, preferences JSON, per-user transcript retention |
| `Scenario` | current published config (JSON) + denormalised columns; `version` |
| `ScenarioVersion` | immutable config snapshot per version (unique `scenarioId+version`, content hash) |
| `Session` | practice session: scenario + version, status, mode, structured `simulationState`, provider, timings |
| `SessionMessage` | speaker, content, `sequenceNumber` (unique per session), `clientMessageId` (unique per session) |
| `SessionAssessment` | one per session (unique `sessionId` ⇒ no duplicate jobs), status, attempts, JSON report |
| `Subscription` | one per user; provider customer/subscription ids, plan, status, period end |
| `UsageRecord` | sessions, AI tokens, voice seconds, assessments — counts only, never content |
| `WebhookEvent` | processed Stripe event ids (idempotency) |
| `PlanOverride` | admin-set plan with optional expiry; wins over Stripe and the complimentary list |
| `ScenarioSettings` | admin overrides per scenario (tier, visible, voice, guided, walk-outs, feedback); never touched by the seed |
| `AppSetting` | runtime key-value settings from the admin panel (plan-wide voice switches) |
| `AdminAuditEntry` | append-only admin action log (ids and plan values only, no FK so it survives deletion) |

Plan resolution order (`getEntitlements`): unexpired `PlanOverride`, then
`COMPLIMENTARY_PREMIUM_EMAILS` (unless paying through Stripe), then the `Subscription` record.
The admin panel (`server/admin`, `app/admin`, `app/api/admin`) is described in `docs/admin.md`.

All user-owned rows cascade on user deletion (account deletion removes everything). Deleting a
session sets `UsageRecord.sessionId` to null so allowances stay accurate.

### Authorisation (row-level security equivalent)

PostgreSQL RLS is not enabled in the MVP. The equivalent control is enforced in the service layer:
every read/write of user-owned data filters by the authenticated `userId` obtained from the
server-side session (`requireUser`), never from input. Ownership failures return 404. The
integration suite (`apps/web/test/integration`) asserts cross-user isolation for read, message,
complete, assessment and delete. Enabling database RLS as defence-in-depth (per-request
`SET LOCAL app.user_id` in a transaction) is listed in `docs/status.md`.

## Scenario engine

Scenarios are JSON records validated by `ScenarioConfigSchema` (`packages/shared/src/scenario.ts`):
profile, presenting issue, hidden background, emotional starting state, state dynamics, disclosure
map, interaction guidance, mock dialogue lines, learning objectives, assessment rubric, safety notes.
`pnpm db:seed` upserts them; a changed content hash bumps `version` and stores a new
`ScenarioVersion`. Sessions pin the version they started with. Adding a scenario = adding a JSON file.

Filtering (`filterScenarios`) supports approach, difficulty, presenting issue, adult age band,
communication style, learning-objective dimension and free text.

## Simulation engine (`server/simulation`)

The **client simulator** and the **assessor** are separate.

1. `analysis.ts` — transparent heuristics on the student's utterance (open/closed/stacked questions,
   empathy, reflection, advice, judgement, collaboration…), with verbatim evidence sentences.
2. `state.ts` — structured, scenario-bounded emotional state (trust, openness, distress,
   engagement). Updates are capped per turn (`maxDeltaPerTurn`), clamped to scenario bounds and include
   a small deterministic jitter, so no phrase guarantees a client "opens up".
3. Disclosure rules — `initial` (always), `exploration` (after N exploratory turns or a topical
   question), `rapport` (trust ≥ threshold), `withheld` (high trust **and** a directly relevant question;
   may never be disclosed). These are simulation rules, not claims about real people.
4. `simulator.ts` — computes the new state server-side, then asks the provider for the wording only:
   - **LLM provider**: a structured prompt rebuilt each turn from config + state (`prompt.ts`), with a
     bounded history window (24 messages), the list of currently *allowed* disclosures, locked topics
     named without content, and hard boundaries (no grading/coaching, no claiming to be real, no
     contradicting facts, no crisis content). JSON reply `{reply, disclosedIds}`; ids are filtered to
     those the state allowed.
   - **Offline mock** (`mock-simulator.ts`): deterministic per session/turn, composed only from the
     scenario's mock dialogue lines and disclosure content — it cannot invent facts. Labelled in the UI.
5. Persistence — the provider call happens *before* any write; then student message, client reply
   and new state are written in one transaction guarded by optimistic concurrency. Retries with the
   same `clientMessageId` return the original pair.

## Rupture, repair and walk-outs

The engine also tracks **frustration** (0-1, separate from distress) and a **stance**:
`settled → uneasy → irritated → leaving → left`. All of it is decided server-side in
`simulation/state.ts`; providers (AI or the offline simulator) only voice the stance.

- Frustration rises with dismissive or directive responses (judgement/minimising, early advice,
  definitive formulations, stacked questions…) and eases with empathy, reflection, collaboration and
  — most strongly — explicit **repair** (acknowledging the strain, apologising, inviting feedback).
  Changes are capped per turn; thresholds are `uneasy 0.3`, `irritated 0.5`, `leaving 0.68`.
- **Walk-out needs a final warning:** only a client already in `leaving` can move to `left`, and only
  if the student's next turn doesn't bring frustration down. A single remark never ends a session.
- Per-scenario `rupture.tolerance` (`off | high | medium | low`) scales sensitivity; `off` clients
  (e.g. the beginner scenario) become frustrated and withdraw but never leave. Each scenario supplies
  its own warning lines, exit lines, repair responses and `nonverbalCues`.
- Clients may express frustration in words and by leaving; prompts forbid insults, threats or abuse.
- Replies can carry non-verbal cues as `[stage directions]`; both apps render them via `splitReply`.
- When the client leaves, the exit message, the state and `status=COMPLETED, endReason=CLIENT_LEFT`
  are written in one transaction, the assessment job is created, and feedback runs immediately. The
  assessor receives the outcome and timeline and addresses rupture and repair (as a learning moment,
  never a "fail").
- A per-turn **timeline** (comfort/trust, frustration, stance, repair) is stored in the session state
  and shown after the session in the report (web chart with table view; Android "turning points").
- **Guided practice** (opt-in, beginner scenarios only) shows a word-only "Leah seems: cautious" line
  after each reply. There is deliberately no live numeric meter: the simulated client must not coach
  the student during the session, and students should learn to read the client's cues.

Chart colours: comfort `#00897b`, frustration `#6f62bd` (dashed), validated for contrast and colour
vision deficiency on the light surface.

## Session lifecycle

`POST /api/sessions` (scenario access + monthly allowance + acknowledgement required) →
`POST /messages` (rate limited, per-session message cap) → `POST /complete` (atomic
`ACTIVE→COMPLETED` once; creates the assessment job via upsert; runs it after the response with
Next's `after()`) → client polls `GET /assessment` → report. `POST /assess` retries a failed job.
Job claiming is atomic (`updateMany` on status), so concurrent triggers run once; stale `RUNNING`
jobs (>5 min) can be reclaimed. Interrupted sessions stay `ACTIVE` and can be resumed from the
dashboard; clients resync the transcript on reconnect.

Duration counts until the last activity plus a 5-minute grace, not idle time.

## Assessment engine (`server/assessment`)

Output conforms to `AssessmentReportSchema`: per dimension — relevance, qualitative indicator
(`insufficient_evidence | emerging | developing | consistent`), observations (factual) kept separate
from a tentative interpretation, verbatim evidence (message id + sequence + quote + note), why it
matters, strengths, opportunities, alternatives and a practice objective; plus summary, reflective
questions, limitations and disclaimer. No numeric score.

- `llm-assessor.ts`: rubric-driven prompt, JSON output validated with Zod.
- `mock-assessor.ts`: rule-based, cites only sentences detected in student messages; says when there
  is insufficient evidence.
- Every report passes through `verifyEvidence` (shared): quotes must appear verbatim in the
  referenced message with matching sequence number; unverifiable evidence is removed and dimensions
  left without evidence are downgraded to "insufficient evidence". If the LLM fails or returns invalid
  output, the mock assessor is used and the report says so.
- Free plan gets a reduced report (`toBasicReport`).

## Providers

| Adapter | File | Config |
| --- | --- | --- |
| Text (simulator/assessor) | `server/ai/providers.ts` | `AI_TEXT_PROVIDER=openai\|anthropic\|openai-compatible`, `AI_TEXT_API_KEY`, `AI_TEXT_MODEL`, `AI_TEXT_BASE_URL`, `AI_TEXT_TIMEOUT_MS`, `AI_TEXT_JSON_MODE` |
| Voice (realtime) | `server/voice/provider.ts` | `AI_VOICE_PROVIDER=openai-realtime`, `AI_VOICE_API_KEY` |

The voice adapter exchanges the server key for a short-lived client secret (≤10 min) scoped to the
session's persona instructions. The web client connects via WebRTC; audio never touches our server;
text transcripts are posted to `/api/sessions/:id/transcript`; elapsed voice seconds are reported
and capped server-side.

## API

| Method & path | Purpose |
| --- | --- |
| `GET/POST /api/auth/*` | Better Auth (sign-up/in/out, password reset, change password, delete user) |
| `GET /api/health` | liveness + DB + provider configuration |
| `GET /api/scenarios` | catalogue with filters (`approach`, `difficulty`, `issue`, `ageBand`, `communicationStyle`, `objective`, `q`) |
| `GET /api/scenarios/:id` | detail (id or slug); never includes hidden background |
| `GET/POST/DELETE /api/sessions` | list / create / delete all |
| `GET/DELETE /api/sessions/:id` | detail (debrief only after completion) / delete |
| `POST /api/sessions/:id/messages` | send a student message, get the client reply |
| `POST /api/sessions/:id/transcript` | append voice transcript entries |
| `POST /api/sessions/:id/complete` | end session (idempotent) |
| `POST /api/sessions/:id/assess` | trigger/retry assessment |
| `GET /api/sessions/:id/assessment` | assessment status + report |
| `GET /api/progress` · `GET /api/usage` | progress and plan/allowance |
| `GET/PATCH /api/me` · `GET /api/me/export` | profile/preferences/retention · data export |
| `POST /api/voice/session` · `POST /api/voice/usage` | short-lived voice credentials · usage |
| `POST /api/billing/checkout` · `/portal` · `/webhook` | Stripe |

Errors: `{ "error": { "code", "message", "details?" } }`.

## Auth origins and guests

Better Auth rejects state-changing auth requests whose `Origin` isn't trusted (CSRF protection).
Trusted origins are `APP_URL`, `AUTH_TRUSTED_ORIGINS`, and the origin derived from the request's own
`Host`/`X-Forwarded-Host` — so the app works when opened via `127.0.0.1`, a LAN IP or another port,
while cross-site origins are still rejected. The check is forced on even under `NODE_ENV=test`.

Guests use Better Auth's anonymous plugin (`POST /api/auth/sign-in/anonymous`, body
`{"over18Confirmed": true}`). `User.isAnonymous` marks them; `/api/me` returns `isGuest`.

## Rate limiting

Better Auth's limiter covers auth endpoints (sign-in 5/min, sign-up 5/5 min, reset 3/5 min,
delete 3/5 min). `server/rate-limit.ts` covers session creation, AI messages, assessments, voice,
billing and account actions. Both are in-memory, suitable for a single container; use Redis/DB
storage before scaling horizontally.
