"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Download, Trash2 } from "lucide-react";
import type { MeDTO } from "@psycoach/shared";
import { api, ApiClientError } from "@/lib/api-client";
import { authClient } from "@/lib/auth-client";
import { Button, Card, Field, Notice, inputClass } from "../ui";

function useStatus() {
  const [status, setStatus] = useState<{ tone: "info" | "warning"; text: string } | null>(null);
  return {
    status,
    ok: (text: string) => setStatus({ tone: "info", text }),
    fail: (text: string) => setStatus({ tone: "warning", text }),
    clear: () => setStatus(null),
  };
}

export function ProfileSettings({ me }: { me: MeDTO }) {
  const router = useRouter();
  const s = useStatus();
  const [loading, setLoading] = useState(false);
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setLoading(true);
    try {
      await api("/api/me", {
        method: "PATCH",
        json: {
          displayName: String(f.get("displayName")),
          experienceLevel: String(f.get("experienceLevel")),
          preferredMode: String(f.get("preferredMode")),
        },
      });
      s.ok("Profile saved.");
      router.refresh();
    } catch (err) {
      s.fail((err as ApiClientError).message);
    }
    setLoading(false);
  }
  return (
    <Card>
      <h2 className="mb-4 font-semibold">Profile &amp; preferences</h2>
      <form method="post" onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
        <Field id="displayName" label="Display name">
          <input
            id="displayName"
            name="displayName"
            defaultValue={me.user.displayName}
            maxLength={60}
            required
            className={inputClass}
          />
        </Field>
        <Field id="email" label="Email">
          <input
            id="email"
            value={me.user.isGuest ? "Guest account (no email)" : me.user.email}
            disabled
            className={`${inputClass} bg-sand-100`}
          />
        </Field>
        <Field id="experienceLevel" label="Experience level">
          <select
            id="experienceLevel"
            name="experienceLevel"
            defaultValue={me.profile.experienceLevel}
            className={inputClass}
          >
            <option value="NEW">New to counselling skills</option>
            <option value="IN_TRAINING">In training</option>
            <option value="QUALIFIED_CPD">Qualified (CPD practice)</option>
          </select>
        </Field>
        <Field id="preferredMode" label="Preferred practice mode">
          <select
            id="preferredMode"
            name="preferredMode"
            defaultValue={me.profile.preferredMode}
            className={inputClass}
          >
            <option value="TEXT">Text</option>
            <option value="VOICE">Voice (where available)</option>
          </select>
        </Field>
        <div className="sm:col-span-2 flex items-center gap-3">
          <Button type="submit" loading={loading}>
            Save profile
          </Button>
          {s.status && (
            <span role="status" className="text-sm text-ink-700">
              {s.status.text}
            </span>
          )}
        </div>
      </form>
    </Card>
  );
}

export function PrivacySettings({ me }: { me: MeDTO }) {
  const router = useRouter();
  const s = useStatus();
  const [confirmAll, setConfirmAll] = useState(false);
  const [loading, setLoading] = useState<string | null>(null);
  const options = [30, 90, 180, 365].filter((d) => d <= me.retentionPolicy.maxDays);
  async function saveRetention(days: number) {
    setLoading("retention");
    try {
      await api("/api/me", { method: "PATCH", json: { transcriptRetentionDays: days } });
      s.ok(`Transcripts will be deleted automatically after ${days} days.`);
      router.refresh();
    } catch (err) {
      s.fail((err as ApiClientError).message);
    }
    setLoading(null);
  }
  async function deleteAll() {
    setLoading("all");
    try {
      const r = await api<{ deleted: number }>("/api/sessions", { method: "DELETE" });
      s.ok(`Deleted ${r.deleted} session(s), including transcripts and feedback.`);
      setConfirmAll(false);
      router.refresh();
    } catch (err) {
      s.fail((err as ApiClientError).message);
    }
    setLoading(null);
  }
  return (
    <Card className="space-y-5">
      <div>
        <h2 className="font-semibold">Privacy &amp; data</h2>
        <p className="mt-1 text-sm text-ink-500">
          PsychCoach never stores raw audio. Transcripts and feedback are kept until you delete them
          or the retention period ends.
        </p>
      </div>
      {s.status && <Notice tone={s.status.tone}>{s.status.text}</Notice>}
      <Field
        id="retention"
        label="Automatically delete transcripts after"
        hint={`Server default is ${me.retentionPolicy.defaultDays} days. Deletion runs on a scheduled job.`}
      >
        <select
          id="retention"
          defaultValue={me.profile.transcriptRetentionDays}
          onChange={(e) => saveRetention(Number(e.target.value))}
          disabled={loading === "retention"}
          className={`${inputClass} sm:max-w-xs`}
        >
          {[...new Set([...options, me.profile.transcriptRetentionDays])]
            .sort((a, b) => a - b)
            .map((d) => (
              <option key={d} value={d}>
                {d} days
              </option>
            ))}
        </select>
      </Field>
      <div className="flex flex-wrap gap-3">
        <a
          href="/api/me/export"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-sand-300 bg-white px-4 text-sm font-medium hover:bg-sand-100"
          download
        >
          <Download aria-hidden className="size-4" /> Export my data (JSON)
        </a>
        {!confirmAll ? (
          <Button variant="secondary" onClick={() => setConfirmAll(true)}>
            <Trash2 aria-hidden className="size-4" /> Delete all transcripts
          </Button>
        ) : (
          <span
            className="inline-flex flex-wrap items-center gap-2 text-sm"
            role="group"
            aria-label="Confirm delete all"
          >
            Delete every session, transcript and report?
            <Button variant="danger" size="sm" onClick={deleteAll} loading={loading === "all"}>
              Delete all
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirmAll(false)}>
              Cancel
            </Button>
          </span>
        )}
      </div>
    </Card>
  );
}

export function SecuritySettings() {
  const s = useStatus();
  const [loading, setLoading] = useState(false);
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const newPassword = String(f.get("newPassword"));
    if (newPassword.length < 10) return s.fail("Use a password of at least 10 characters.");
    setLoading(true);
    const { error } = await authClient.changePassword({
      currentPassword: String(f.get("currentPassword")),
      newPassword,
      revokeOtherSessions: true,
    });
    setLoading(false);
    if (error)
      return s.fail("Your current password is incorrect, or the new password isn't allowed.");
    form.reset();
    s.ok("Password changed. Other devices have been signed out.");
  }
  return (
    <Card>
      <h2 className="mb-4 font-semibold">Password</h2>
      <form method="post" onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
        <Field id="currentPassword" label="Current password">
          <input
            id="currentPassword"
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            required
            className={inputClass}
          />
        </Field>
        <Field id="newPassword" label="New password" hint="At least 10 characters.">
          <input
            id="newPassword"
            name="newPassword"
            type="password"
            autoComplete="new-password"
            required
            className={inputClass}
          />
        </Field>
        <div className="sm:col-span-2 flex items-center gap-3">
          <Button type="submit" loading={loading} variant="secondary">
            Change password
          </Button>
          {s.status && (
            <span role="status" className="text-sm text-ink-700">
              {s.status.text}
            </span>
          )}
        </div>
      </form>
    </Card>
  );
}

export function DeleteAccount() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (f.get("confirm") !== "DELETE") return setError("Type DELETE to confirm.");
    setLoading(true);
    const { error } = await authClient.deleteUser({ password: String(f.get("password")) });
    setLoading(false);
    if (error)
      return setError(error.message ?? "Couldn't delete your account. Check your password.");
    router.push("/?account=deleted");
  }
  return (
    <Card className="border-rose-100">
      <h2 className="font-semibold text-rose-700">Delete account</h2>
      <p className="mt-1 text-sm text-ink-500">
        Permanently deletes your account, all sessions, transcripts, reports and usage history. Any
        active subscription is cancelled. This cannot be undone.
      </p>
      {!open ? (
        <Button variant="secondary" className="mt-4" onClick={() => setOpen(true)}>
          Delete my account…
        </Button>
      ) : (
        <form method="post" onSubmit={onSubmit} className="mt-4 grid gap-4 sm:grid-cols-2">
          {error && (
            <Notice tone="warning" className="sm:col-span-2">
              {error}
            </Notice>
          )}
          <Field id="del-password" label="Your password">
            <input
              id="del-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              className={inputClass}
            />
          </Field>
          <Field id="del-confirm" label='Type "DELETE" to confirm'>
            <input id="del-confirm" name="confirm" required className={inputClass} />
          </Field>
          <div className="sm:col-span-2 flex gap-2">
            <Button type="submit" variant="danger" loading={loading}>
              Permanently delete account
            </Button>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}

export function GuestAccount() {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function remove() {
    setLoading(true);
    const res = await fetch("/api/auth/delete-anonymous-user", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
      credentials: "same-origin",
    }).catch(() => null);
    setLoading(false);
    if (!res?.ok) return setError("Couldn't delete the guest account. Please try again.");
    router.push("/");
    router.refresh();
  }
  return (
    <Card className="space-y-4 border-lavender-100">
      <div>
        <h2 className="font-semibold">Guest account</h2>
        <p className="mt-1 text-sm text-ink-500">
          You&apos;re practising as a guest on the Free plan. Guest accounts have no email or
          password, so you can&apos;t sign back in after signing out, and inactive guest data is
          deleted automatically after a few days. Creating an account keeps your sessions.
        </p>
      </div>
      {error && <Notice tone="warning">{error}</Notice>}
      <div className="flex flex-wrap gap-2">
        <a
          href="/register"
          className="inline-flex min-h-11 items-center rounded-xl bg-lavender-600 px-4 text-sm font-medium text-white hover:bg-lavender-500"
        >
          Create an account
        </a>
        {!confirming ? (
          <Button variant="secondary" onClick={() => setConfirming(true)}>
            Delete guest account and data
          </Button>
        ) : (
          <span className="inline-flex flex-wrap items-center gap-2 text-sm" role="group">
            Permanently delete this guest account and all its sessions?
            <Button variant="danger" size="sm" loading={loading} onClick={remove}>
              Delete
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
          </span>
        )}
      </div>
    </Card>
  );
}
