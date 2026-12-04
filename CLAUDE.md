# CLAUDE.md — working on PsychCoach

PsychCoach is an educational counselling-skills simulator for adult students. Read `README.md` and
`docs/architecture.md` first. Hard product rules live in `docs/safety-privacy.md` — they are
requirements, not suggestions.

## Layout

- `packages/shared` — the API contract (Zod request/response schemas), scenario schema + filtering,
  assessment schema + `verifyEvidence`, plan limits/entitlement resolution, learning content.
  Both clients import it. Change a contract here first, then both clients.
- `packages/ui` — design tokens (mirrored as CSS variables in `apps/web/src/app/globals.css`).
- `apps/web/src/server` — all business logic (framework-agnostic modules called by route handlers):
  `sessions/`, `simulation/`, `assessment/`, `ai/`, `voice/`, `billing/`, `entitlements.ts`.
- `apps/web/src/server/admin`, `app/admin`, `app/api/admin` — LAN-only admin panel, served only
  when `APP_MODE=admin` (see `docs/admin.md`). Every admin change must write an `AdminAuditEntry`.
- `apps/web/src/app/api` — thin route handlers: auth → rate limit → validate → service → validate output.
- `apps/mobile` — Expo Router app; `src/lib/api.ts` is the typed bearer-token client.
- `prisma/` — schema, migrations, `seed.ts`, scenario JSON in `seed-data/scenarios/`.

## Commands

```bash
pnpm dev                      # web on :3000 (reads root .env)
pnpm db:migrate               # create a migration while developing the schema
pnpm db:deploy && pnpm db:seed
pnpm lint && pnpm typecheck && pnpm test
pnpm --filter @psycoach/web build && pnpm test:e2e
pnpm --filter @psycoach/mobile export:android   # verify the Android JS bundle compiles
```

## Rules

- **Authorisation:** every query on user-owned data is scoped by the server-side `userId` from
  `requireUser()`. Never accept a userId, plan or entitlement from the client. Missing/foreign
  records return 404 (not 403) to avoid leaking existence.
- **Validation:** parse inputs with shared Zod schemas; validate outgoing DTOs with `validated()`.
- **No secrets or conversation content in logs.** Use `logger` with ids and counts only.
- **AI is behind adapters** (`server/ai/providers.ts`, `server/voice/provider.ts`). Tests must use
  mocks; never make paid calls in tests. When no provider is configured the UI must say so.
- **Assessment:** evidence quotes must be verbatim; always run `verifyEvidence` before storing.
  No single numeric score. Say "insufficient evidence" rather than inventing feedback.
- **Scenarios are data.** Add or edit `prisma/seed-data/scenarios/*.json`, then `pnpm db:seed`
  (bumps the version and stores an immutable `ScenarioVersion`). Adult, fictional clients only.
  No child/adolescent, hypnosis or crisis/self-harm/abuse scenarios without recorded professional
  review (`safetyNotes.sensitiveContent` + `professionalReview.reviewed`, enforced by the schema).
- **Idempotency:** session completion, assessment jobs, message sends (`clientMessageId`) and Stripe
  webhooks are idempotent — keep them that way.
- **Honesty:** never fake voice connectivity, payment success, clinical validation or APK generation.
  Label demo/mock behaviour in the UI.
- Do not run destructive Prisma commands (`migrate reset`) against shared databases.
