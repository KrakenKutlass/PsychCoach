# Admin panel

A separate, LAN-only interface for managing users, their subscriptions and how scenarios are
offered. It runs as its own
`admin` container in the same compose stack, built from the same image as the web app.

## How it is separated from the public app

| | `web` container | `admin` container |
| --- | --- | --- |
| Started with | (no `APP_MODE`) | `APP_MODE=admin` |
| Default port | `WEB_PORT` (3000) | `ADMIN_BIND_ADDRESS:ADMIN_PORT` (0.0.0.0:3001) |
| `/admin`, `/api/admin/*` | 404 | Served |
| Student pages and APIs | Served | 404 |

`src/proxy.ts` enforces the split, and every admin route and page also checks the mode itself
(`server/admin/guard.ts`), so the proxy is not the only line of defence.

**Keep it off the internet.** Set `ADMIN_BIND_ADDRESS` to the server's LAN IP (for example
`192.168.1.50`) and do not forward the admin port on your router. If the server has a public IP,
firewall the port as well.

## Signing in

There is one preset login, set in `.env` or your stack manager:

```env
ADMIN_USERNAME=admin
ADMIN_PASSWORD=a-long-password-of-12-or-more-characters
```

- There is no default. If either value is missing, or the password is shorter than 12
  characters, the admin container exits at start-up and logs `admin.config_invalid` with the
  reason. The web container is not affected.
- The admin login is separate from student accounts and does not appear in the user list.
- Credentials are compared in constant time; sign-in is limited to 5 attempts per 15 minutes per
  address; sessions are a signed `HttpOnly`, `SameSite=Strict` cookie that lasts 8 hours.
- Changing `ADMIN_USERNAME`, `ADMIN_PASSWORD` or `AUTH_SECRET` signs out every admin session.
- State-changing requests must come from the panel's own origin (CSRF protection).

## What it can do

**Users** (`/admin`): totals (registered, Premium, guests, suspended, active sessions, sessions
this month) and a searchable, filterable list (email, name or user id; all, registered, guests,
Premium, suspended).

**User detail** (`/admin/users/:id`):

- Account details, effective plan and *why* (admin override, complimentary env list, Stripe or
  none), subscription record, usage this month against plan limits and the user's admin history.
- **Plan override:** set Premium or Free with an optional expiry date and a note. An override
  takes priority over Stripe and `COMPLIMENTARY_PREMIUM_EMAILS` until it expires or is removed, so
  a later Stripe webhook cannot silently undo it. Removing it returns the user to whatever Stripe
  or the complimentary list says. Forcing Free does not stop Stripe billing; the panel warns you.
- **Cancel Stripe subscription:** cancels immediately in Stripe (needs `STRIPE_SECRET_KEY`).
- **Suspend or reactivate:** suspending signs the user out everywhere (web and Android) and blocks
  sign-in with a clear message until reactivated. Their data is kept. A reason is required.
- **Temporary password:** replaces the password and signs the user out everywhere. The panel can
  generate one; it is shown once and never stored in readable form.
- **Delete account:** type the user's email (or a guest's user id) to confirm. Cancels any Stripe
  subscription first, then deletes the account and all of its data. Cannot be undone.

**Scenarios** (`/admin/scenarios`):

- **Live voice chat by plan:** switch voice on or off for everyone on Trial (Free) or Member
  (Premium). The monthly allowance from `FREE_MONTHLY_VOICE_MINUTES` and
  `PREMIUM_MONTHLY_VOICE_MINUTES` still applies when switched on.
- **Per scenario**, each setting is either "Default" (follow the scenario file) or a chosen value:

  | Setting | Choices | Effect |
  | --- | --- | --- |
  | Availability | Trial (Free plan) or Member (Premium) | Which plan can start it |
  | Visible to students | Visible or Hidden | Hidden scenarios leave the library; sessions in progress can finish and old reports stay readable |
  | Live voice chat | On or Off | Voice is offered only when this and the plan both allow it |
  | Guided practice | On or Off | The opt-in word-only indicator (default: beginner scenarios) |
  | Walk-outs | Off, Easy-going, Moderate or Short-fused | How readily the client storms out |
  | Feedback report | On or Off | Off records the report as skipped and tells the student |

Settings live in their own table (`ScenarioSettings`), so re-seeding the scenario files on deploy
never overwrites them. They apply immediately, including to sessions in progress. A scenario the
seed withheld for missing professional review cannot be made visible from the panel. New scenarios
are still added as JSON files in `prisma/seed-data/scenarios/` and appear after the next deploy.

**Audit log** (`/admin/audit`): every admin sign-in, failed sign-in and change, newest first, with
before and after values and the note. Entries are append-only and keep ids and plan values only:
no passwords, no conversation content, and no email or name for deleted users.

## Data model

- `User.suspendedAt`, `User.suspendedReason`
- `PlanOverride` (one per user): plan, optional expiry, note
- `ScenarioSettings` (one per scenario): nullable overrides; null means the file's default
- `AppSetting`: key-value runtime settings, currently `voice.free` and `voice.premium`
- `SessionAssessment.status = SKIPPED` when feedback was off for the scenario
- `AdminAuditEntry`: action, target user id (no foreign key, so entries survive deletion),
  before and after details, note
