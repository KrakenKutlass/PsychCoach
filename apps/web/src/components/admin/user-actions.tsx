"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { api, ApiClientError } from "@/lib/api-client";
import { Button, Card, Field, Notice, inputClass } from "../ui";

interface Props {
  user: {
    id: string;
    email: string | null;
    isGuest: boolean;
    suspended: boolean;
    hasPassword: boolean;
    override: {
      plan: string;
      expiresAt: string | null;
      expired: boolean;
      note: string | null;
    } | null;
    subscription: { status: string; stripeManaged: boolean } | null;
  };
}

type Status = { tone: "info" | "warning"; text: string } | null;

function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>(null);
  async function run(key: string, path: string, method: string, json: unknown, done: string) {
    setBusy(key);
    setStatus(null);
    try {
      await api(path, { method, json });
      setStatus({ tone: "info", text: done });
      router.refresh();
      return true;
    } catch (err) {
      setStatus({ tone: "warning", text: (err as ApiClientError).message });
      return false;
    } finally {
      setBusy(null);
    }
  }
  return { busy, status, run };
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <h2 className="font-semibold">{title}</h2>
      {description && <p className="mt-1 text-sm text-ink-500">{description}</p>}
      <div className="mt-4">{children}</div>
    </Card>
  );
}

/** A date input value (YYYY-MM-DD) as the end of that day in UTC. */
function endOfDayIso(date: string): string {
  return new Date(`${date}T23:59:59.000Z`).toISOString();
}

function generatePassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

export function UserActions({ user }: Props) {
  const a = useAction();
  const base = `/api/admin/users/${user.id}`;
  const [plan, setPlan] = useState(user.override?.plan ?? "premium");
  const [expiry, setExpiry] = useState(user.override?.expiresAt?.slice(0, 10) ?? "");
  const [planNote, setPlanNote] = useState("");
  const [reason, setReason] = useState("");
  const [password, setPassword] = useState("");
  const [shownPassword, setShownPassword] = useState<string | null>(null);
  const [confirmEmail, setConfirmEmail] = useState("");
  const router = useRouter();
  const tomorrow = new Date(Date.now() + 86400_000).toISOString().slice(0, 10);
  const confirmTarget = user.isGuest ? user.id : (user.email ?? "");
  const stripeActive =
    !!user.subscription?.stripeManaged &&
    ["active", "trialing", "past_due"].includes(user.subscription.status);

  return (
    <div className="space-y-6">
      {a.status && (
        <Notice tone={a.status.tone} className="sticky top-2 z-10">
          {a.status.text}
        </Notice>
      )}

      <Section
        title="Plan"
        description="An admin override takes priority over Stripe and the complimentary list until it expires or is removed."
      >
        <form
          className="grid gap-4 sm:grid-cols-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await a.run(
              "plan",
              `${base}/plan`,
              "PUT",
              { plan, expiresAt: expiry ? endOfDayIso(expiry) : null, note: planNote || undefined },
              "Plan override saved.",
            );
            if (ok) setPlanNote("");
          }}
        >
          <Field id="plan" label="Plan">
            <select
              id="plan"
              value={plan}
              onChange={(e) => setPlan(e.target.value)}
              className={inputClass}
            >
              <option value="premium">Premium</option>
              <option value="free">Free</option>
            </select>
          </Field>
          <Field id="expiry" label="Expires (optional)" hint="Leave blank for no expiry.">
            <input
              id="expiry"
              type="date"
              min={tomorrow}
              value={expiry}
              onChange={(e) => setExpiry(e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field id="planNote" label="Note (optional)">
            <input
              id="planNote"
              value={planNote}
              maxLength={500}
              onChange={(e) => setPlanNote(e.target.value)}
              className={inputClass}
            />
          </Field>
          {plan === "free" && stripeActive && (
            <Notice tone="warning" className="sm:col-span-3">
              This user pays through Stripe. Forcing Free does not stop their billing; cancel the
              Stripe subscription below as well if that is what you intend.
            </Notice>
          )}
          <div className="flex flex-wrap gap-2 sm:col-span-3">
            <Button type="submit" loading={a.busy === "plan"}>
              {user.override ? "Update override" : "Set override"}
            </Button>
            {user.override && (
              <Button
                type="button"
                variant="secondary"
                loading={a.busy === "clear"}
                onClick={() =>
                  a.run(
                    "clear",
                    `${base}/plan`,
                    "DELETE",
                    { note: planNote || undefined },
                    "Plan override removed.",
                  )
                }
              >
                Remove override
              </Button>
            )}
          </div>
        </form>
      </Section>

      {stripeActive && (
        <Section
          title="Stripe subscription"
          description="Cancels the subscription in Stripe immediately. The user is not charged again."
        >
          <Button
            variant="danger"
            loading={a.busy === "cancel"}
            onClick={() => {
              if (window.confirm("Cancel this user's Stripe subscription now?")) {
                void a.run(
                  "cancel",
                  `${base}/subscription`,
                  "DELETE",
                  {},
                  "Stripe subscription cancelled.",
                );
              }
            }}
          >
            Cancel Stripe subscription
          </Button>
        </Section>
      )}

      <Section
        title={user.suspended ? "Reactivate account" : "Suspend account"}
        description={
          user.suspended
            ? "Lets the user sign in again."
            : "Signs the user out everywhere and blocks sign-in until reactivated. Their data is kept."
        }
      >
        {user.suspended ? (
          <Button
            loading={a.busy === "reactivate"}
            onClick={() =>
              a.run("reactivate", `${base}/suspension`, "DELETE", {}, "Account reactivated.")
            }
          >
            Reactivate
          </Button>
        ) : (
          <form
            className="flex flex-col gap-2 sm:flex-row sm:items-end"
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await a.run(
                  "suspend",
                  `${base}/suspension`,
                  "POST",
                  { reason },
                  "Account suspended.",
                )
              )
                setReason("");
            }}
          >
            <div className="flex-1">
              <Field id="reason" label="Reason (recorded in the audit log)">
                <input
                  id="reason"
                  required
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className={inputClass}
                />
              </Field>
            </div>
            <Button type="submit" variant="danger" loading={a.busy === "suspend"}>
              Suspend
            </Button>
          </form>
        )}
      </Section>

      {!user.isGuest && user.hasPassword && (
        <Section
          title="Temporary password"
          description="Replaces the user's password and signs them out everywhere. Give it to them securely and ask them to change it in Settings."
        >
          <form
            className="flex flex-col gap-2 sm:flex-row sm:items-end"
            onSubmit={async (e) => {
              e.preventDefault();
              const pw = password;
              if (
                await a.run(
                  "password",
                  `${base}/password`,
                  "POST",
                  { password: pw },
                  "Temporary password set.",
                )
              ) {
                setShownPassword(pw);
                setPassword("");
              }
            }}
          >
            <div className="flex-1">
              <Field id="tempPassword" label="New password" hint="At least 10 characters.">
                <input
                  id="tempPassword"
                  required
                  minLength={10}
                  maxLength={128}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={`${inputClass} font-mono`}
                />
              </Field>
            </div>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setPassword(generatePassword())}
            >
              Generate
            </Button>
            <Button type="submit" loading={a.busy === "password"}>
              Set password
            </Button>
          </form>
          {shownPassword && (
            <p className="mt-3 rounded-lg bg-sand-100 p-3 text-sm">
              New password: <code className="font-mono font-semibold">{shownPassword}</code>. It is
              not stored anywhere you can see again.
            </p>
          )}
        </Section>
      )}

      <Section
        title="Delete account"
        description="Permanently deletes the account and all of its sessions, transcripts, feedback and usage records. Any Stripe subscription is cancelled first. This cannot be undone."
      >
        <form
          className="flex flex-col gap-2 sm:flex-row sm:items-end"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await a.run("delete", base, "DELETE", { confirmEmail }, "Account deleted.")) {
              router.replace("/admin");
            }
          }}
        >
          <div className="flex-1">
            <Field
              id="confirmEmail"
              label={
                user.isGuest ? "Type the user id to confirm" : "Type the email address to confirm"
              }
              hint={confirmTarget}
            >
              <input
                id="confirmEmail"
                required
                autoComplete="off"
                value={confirmEmail}
                onChange={(e) => setConfirmEmail(e.target.value)}
                className={inputClass}
              />
            </Field>
          </div>
          <Button
            type="submit"
            variant="danger"
            loading={a.busy === "delete"}
            disabled={confirmEmail.trim().toLowerCase() !== confirmTarget.toLowerCase()}
          >
            Delete permanently
          </Button>
        </form>
      </Section>
    </div>
  );
}
