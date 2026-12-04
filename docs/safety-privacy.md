# Safety, privacy and professional boundaries

These are product requirements. This document describes what the software does; it is **not** a
compliance statement. A disclaimer does not make the product compliant with anything.

## Implemented safeguards

| Requirement | Implementation |
| --- | --- |
| Adults only (18+) | Registration requires an 18+ attestation, enforced server-side by an auth hook (`over18Confirmed`). |
| Guest access | "Continue as guest" requires the same 18+ confirmation (server-enforced), is rate limited (5 per 5 min per IP), gets the Free plan only, and is purged with all its data after `GUEST_RETENTION_DAYS` (default 7) without sign-in activity. Registering migrates the guest's sessions to the new account. Disable with `GUEST_ACCESS_ENABLED=false`. |
| Fictional, adult scenarios only | Schema enforces client age ≥ 18 and adult age bands; content is original and fictional. Avatars are abstract initials. |
| No child/adolescent, hypnosis or real-case scenarios | None exist; no upload or case-import feature exists. |
| Sensitive topics (self-harm, suicide, abuse, immediate danger) | Excluded from the MVP. `safetyNotes.sensitiveContent` + `professionalReview.reviewed` is reserved; the schema rejects sensitive scenarios without recorded review and the seed won't publish them. Simulator prompts forbid introducing such content and give scripted, non-escalating answers if a student raises risk. |
| Training disclaimer & no real client data | Shown at registration, on the scenario page (acknowledgement required to start — enforced by the API), in the session room and in feedback. |
| Not therapy / crisis support | Disclaimer + crisis signpost in settings, terms and footer. No crisis protocol is improvised. |
| AI output not authoritative | Feedback is labelled as educational reflection, demo vs AI is labelled, limitations listed, quotes verified, no numeric scores, uncertainty acknowledged. |
| No raw audio retention | Audio streams browser ↔ provider directly; the server stores text transcripts only. |
| Retention & deletion | Default `TRANSCRIPT_RETENTION_DAYS=180` (max `TRANSCRIPT_RETENTION_MAX_DAYS=365`); per-user choice of 30/90/180/365 days; `pnpm retention:purge` deletes expired sessions (schedule daily); delete one session, delete all sessions, JSON export, and full account deletion (cascades; cancels Stripe subscription first). |
| Server-side authorisation | All user data access scoped by the authenticated user id; isolation covered by integration tests. See architecture doc for the RLS note. |
| Input/output validation | Zod on every request body/query; response DTOs validated against the shared contract. |
| Rate limiting | Auth, session creation, AI messages, assessments, voice, billing, account actions. |
| Secrets | Server-side env only; nothing secret in `NEXT_PUBLIC_*` or the Android bundle; `.env` git-ignored; logger redacts sensitive keys and never logs message content. |
| Security headers | `X-Frame-Options: DENY`, `nosniff`, referrer policy, `Permissions-Policy` (microphone self only), COOP. |
| Admin panel | Separate LAN-only container (`APP_MODE=admin`); the public app returns 404 for it. One preset login with no default, constant-time check, rate-limited sign-in, 8-hour `HttpOnly` `SameSite=Strict` cookie and same-origin checks. Admins cannot read transcripts. Every action is written to an append-only audit log holding ids and plan values only. See `docs/admin.md`. |
| Account suspension | Admin-only. Signs the user out everywhere, blocks sign-in and refuses API calls (`403 account_suspended`) until reactivated. |
| Password security | Better Auth (scrypt), min length 10, password-reset tokens expire in 30 min and revoke other sessions. |

## Retention policy (configurable)

1. Practice transcripts and feedback reports are retained for the user's chosen period
   (default 180 days, never more than `TRANSCRIPT_RETENTION_MAX_DAYS`), then deleted by the scheduled
   purge job.
2. Usage records (counts only, no content) are kept for allowance accounting and cost tracking.
3. Deleting a session or account is immediate in the primary database. Database backups follow the
   operator's backup retention (to be defined).
4. No raw audio is stored at any time.

Example cron for Docker deployments: `0 3 * * * docker compose run --rm migrate ./node_modules/.bin/tsx scripts/purge-expired-transcripts.ts`.

## Open questions for professional review before public launch

**Clinical / educational**
- Review of all five scenarios, rubrics and feedback wording by qualified counselling/psychotherapy educators.
- Whether the qualitative indicators and their labels are appropriate and not misleading.
- Whether feedback heuristics or prompts encode one therapeutic school's preferences as "correct".
- Policy for students who disclose personal distress during a session (signposting copy, escalation).
- Process and reviewers before any sensitive-content scenario is ever published.

**Data protection (e.g. UK GDPR / EU GDPR)**
- Controller identity, lawful basis, DPIA (students may write about sensitive topics even in fictional framing).
- Processor agreements, data residency and retention/training terms for each AI provider and Stripe.
- International transfer mechanisms; subprocessors list.
- Age-assurance approach beyond self-attestation, if required.
- Backup retention and deletion propagation.
- Privacy notice and terms (current pages are placeholders, clearly marked).

**Regulatory / commercial**
- Whether any jurisdiction treats the product as a health or wellbeing service (positioning is educational only).
- Consumer subscription law (cancellation, renewals, pricing display, VAT).
- Google Play policies for subscriptions (Play Billing) and health-adjacent apps.
- Accessibility conformance audit (WCAG 2.2 AA target).

**Security**
- Independent penetration test; distributed rate limiting; database RLS as defence in depth;
  email verification; CSP header; monitoring/alerting; secret rotation.
