# PsychCoach

Educational simulation SaaS for psychotherapy and counselling students (18+). Students practise
therapeutic conversations with **fictional** AI clients by text (and voice, where configured), then
reflect on structured, **evidence-linked** feedback drawn from their own transcript.

> PsychCoach is an educational simulation. It is **not** therapy, diagnosis, crisis support, clinical
> supervision or a professional qualification, and its feedback does not measure clinical competence.

| Part | Tech | Location |
| --- | --- | --- |
| Web app + API | Next.js 16 (App Router, route handlers), React 19, Tailwind 4 | `apps/web` |
| Android app | Expo SDK 58, React Native 0.88, Expo Router | `apps/mobile` |
| Shared contract | Zod schemas, types, plans, scenario model, learning content | `packages/shared` |
| Design tokens | Colours, spacing, radii shared by web and Android | `packages/ui` |
| Database | PostgreSQL 16 + Prisma 6 (schema, migrations, seed) | `prisma/` |
| Auth | Better Auth (email/password, scrypt hashing, DB sessions; cookies on web, bearer on Android) | `apps/web/src/server/auth.ts` |
| Payments | Stripe Checkout / Portal / verified idempotent webhooks (test mode) | `apps/web/src/server/billing` |

Both clients use the **same backend, accounts, scenario catalogue, session services and entitlements**.

---

## Quick start — Docker (web + API + PostgreSQL)

```bash
cp .env.example .env    # optional: defaults work for a local demo
docker compose up --build
```

Open **http://localhost:3000** (health: http://localhost:3000/api/health).

Compose runs three services: `db` (PostgreSQL 16, named volume `pgdata`, health-checked), `migrate`
(one-shot `prisma migrate deploy` + idempotent scenario seed) and `web` (non-root standalone Next.js
server with a health check). `web` starts only after `migrate` succeeds.

`docker compose ps -a` shows `migrate` as **`Exited (0)`** — that is expected: it is a one-shot job
that applies migrations and seeds scenarios, then stops. Any other exit code is a real failure
(`docker compose logs migrate`).

To try it without registering, use **Continue as guest** on the sign-in page (18+ confirmation
still required). Guests get the Free plan; registering later keeps their sessions. Turn it off with
`GUEST_ACCESS_ENABLED=false`.

Without any API keys the app runs in a clearly labelled **demo mode**: an offline rule-based
simulated client, a rule-based assessor, voice disabled and billing disabled.

For anything other than local testing set a strong `AUTH_SECRET` and `POSTGRES_PASSWORD` in `.env`.
Change the published port with `WEB_PORT=8080 docker compose up`.

Behind a TLS-inspecting corporate proxy, build with the proxy CA as a BuildKit secret (never stored
in a layer): `docker build --secret id=ca_bundle,src=/path/ca.crt -f docker/web.Dockerfile .`

### Complimentary Premium

Set `COMPLIMENTARY_PREMIUM_EMAILS=a@example.com,b@example.com` (in `.env` or your stack manager)
and redeploy. Listed accounts get Premium with no expiry and no billing — checked every time the
plan is resolved, so it applies to existing and new accounts immediately. Remove an address and redeploy to revoke. Paid
Stripe subscriptions are never changed. There is no email verification yet, so only list
addresses whose owners have registered (or will straight away).

### Admin panel (LAN only)

The stack includes an `admin` container for managing users and subscriptions (plan overrides,
suspension, temporary passwords, deletion and an audit log) and scenarios (Trial or Member,
visibility, live voice, guided practice, walk-outs and feedback, plus plan-wide voice switches). Set `ADMIN_USERNAME` and
`ADMIN_PASSWORD` (12+ characters) before deploying; there is no default login and the admin
container will not start without them. Open `http://<server-lan-ip>:3001`. Bind it to your LAN
address with `ADMIN_BIND_ADDRESS` and never forward that port to the internet. See
[docs/admin.md](docs/admin.md).

## Local development (without Docker)

Requires Node 22+, pnpm 10 and PostgreSQL 16.

```bash
pnpm install
cp .env.example .env          # set DATABASE_URL=postgresql://...@localhost:5432/psycoach
pnpm db:deploy                # apply migrations (or `pnpm db:migrate` while developing the schema)
pnpm db:seed                  # load/refresh the five scenarios
pnpm dev                      # http://localhost:3000
```

Password-reset links are printed to the server console in development (no email provider is wired).
To try Premium features without Stripe: `pnpm dev:grant-premium you@example.com` (refuses in production).

## Android app

```bash
pnpm --filter @psycoach/mobile start          # Expo dev server (Expo Go / emulator)
PSYCOACH_API_URL=http://10.0.2.2:3000 pnpm --filter @psycoach/mobile android   # native run, emulator → host
```

Build an installable APK:

```bash
# Cloud build with EAS (requires a free Expo account: `npx eas-cli login`)
cd apps/mobile && npx eas-cli build --platform android --profile preview

# Or locally, no Expo account (installs the Android SDK into $ANDROID_HOME, default /opt/android-sdk)
PSYCOACH_API_URL=https://your-api.example scripts/build-apk-local.sh
# → apps/mobile/android/app/build/outputs/apk/release/app-release.apk
```

See [docs/android.md](docs/android.md) for signing, API URL per environment, and what is and isn't implemented on Android.

## Checks

```bash
pnpm format:check && pnpm lint && pnpm typecheck
pnpm test                       # shared + mobile + web unit + web integration (needs PostgreSQL)
pnpm --filter @psycoach/web build && pnpm test:e2e   # Playwright journey (uses the test DB)
```

Integration and e2e tests use `TEST_DATABASE_URL` (default
`postgresql://psycoach:psycoach@localhost:5432/psycoach_test`). The setup is non-destructive
(`prisma migrate deploy` + upsert seed) and tests create unique users. No test calls a paid AI provider.

## Environment variables

All documented in [`.env.example`](.env.example). Key ones:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `AUTH_SECRET` | ≥32 chars, signs auth tokens/cookies |
| `APP_URL` | Public URL (auth callbacks, Stripe redirects) |
| `AI_TEXT_PROVIDER` / `AI_TEXT_API_KEY` / `AI_TEXT_MODEL` | `openai` or `anthropic`; blank = offline demo simulator |
| `AI_TEXT_BASE_URL` / `AI_TEXT_TIMEOUT_MS` / `AI_TEXT_JSON_MODE` | Self-hosted/LAN models (see below) |
| `AI_ASSESSMENT_*` | Optional separate assessor provider (defaults to the text provider) |
| `AI_VOICE_PROVIDER` / `AI_VOICE_API_KEY` | `openai-realtime`; blank = voice disabled |
| `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` / `STRIPE_PRICE_PREMIUM_MONTHLY` | Billing; blank = demo mode |
| `FREE_*` / `PREMIUM_*` | Plan allowances |
| `TRANSCRIPT_RETENTION_DAYS` / `TRANSCRIPT_RETENTION_MAX_DAYS` | Retention policy |
| `PSYCOACH_API_URL` | Android build-time public API URL |

### Self-hosted models on your network

Any OpenAI-compatible server works (Ollama, LM Studio, vLLM, llama.cpp `llama-server`, LocalAI,
text-generation-webui). Add to `.env` and run `docker compose up -d`:

```env
AI_TEXT_PROVIDER=ollama                      # or openai-compatible / lmstudio / vllm / llamacpp / local
AI_TEXT_BASE_URL=http://192.168.1.50:11434   # LAN address of the model server; /v1 is appended if no path
AI_TEXT_MODEL=qwen2.5:14b-instruct           # model name as the server knows it
# AI_TEXT_API_KEY=                           # only if your server requires one
# AI_ASSESSMENT_MODEL=                       # optional: a different (e.g. larger) model for feedback
```

The model server must listen on the network, not just localhost (Ollama: `OLLAMA_HOST=0.0.0.0`;
LM Studio: "Serve on local network"; llama.cpp: `--host 0.0.0.0`), and its port must be open in
its firewall. The web container reaches LAN addresses through Docker's default bridge network;
for a server on the Docker host itself use `http://host.docker.internal:<port>`. Check
`/api/health`: `providers.text.provider` should read `openai-compatible` with `mock: false`.
If the server rejects `response_format`, set `AI_TEXT_JSON_MODE=false`. For "thinking" models
(e.g. Qwen3 on vLLM) set `AI_TEXT_EXTRA_BODY={"chat_template_kwargs":{"enable_thinking":false}}`;
any `<think>…</think>` output is stripped and never shown to students. Small models may
return malformed feedback JSON; PsychCoach then falls back to the rule-based assessor and says so
in the report. Live voice still requires OpenAI Realtime.

**Still says "no AI provider configured"?**

1. Open `/api/health`. If `providers.text.mock` is `true`, read `providers.text.issue` (e.g.
   `AI_TEXT_PROVIDER=vllm needs AI_TEXT_MODEL`) or `configError` (an invalid value).
2. Apply `.env` changes with `docker compose up -d` — `docker compose restart` does **not** re-read
   `.env`. After pulling new code use `docker compose up -d --build`.
3. Check the container sees the values: `docker compose exec web printenv | grep ^AI_`.
4. Start a **new** session: each session keeps the mode it started in, so sessions begun in demo
   mode stay in demo mode.

Provider keys stay on the server. The browser and Android app only ever receive short-lived
credentials (e.g. a ~10-minute realtime voice client secret).

## Client realism: rupture and walk-outs

Fictional clients react to how they're treated. Sustained dismissive or directive responses make
them uneasy, then frustrated, then they give a final warning and may **walk out**, ending the
session (per-scenario tolerance; the beginner scenario never walks out). Students can **repair**
the relationship by acknowledging the strain. Replies include non-verbal cues like `[folds arms]`,
and the report shows a comfort timeline and rupture-and-repair feedback. Beginner scenarios offer
an opt-in guided practice indicator. Details: [docs/architecture.md](docs/architecture.md).

## Brand assets

The logo (two people forming an infinity loop, with a speech bubble) is defined once in
`packages/ui/src/brand.ts`. `pnpm brand:assets` regenerates everything from it: SVG masters in
`packages/ui/brand/`, the web favicon (`favicon.ico` 16/32/48 + `icon.svg`), Apple touch icon,
web-app manifest icons (192/512 + maskable), and the Android launcher, adaptive and splash images.

## Documentation

- [docs/architecture.md](docs/architecture.md) — modules, simulation engine, assessment engine, data model, API
- [docs/admin.md](docs/admin.md): the LAN-only admin panel: setup, security and what it can do
- [docs/android.md](docs/android.md) — Android build, signing and status
- [docs/safety-privacy.md](docs/safety-privacy.md) — safeguards, retention, and **open questions for professional review**
- [docs/status.md](docs/status.md) — what is implemented, mocked, or still needs credentials
- [CLAUDE.md](CLAUDE.md) — conventions for contributors and coding agents
