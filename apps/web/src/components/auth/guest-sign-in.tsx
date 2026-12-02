"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { UserRound } from "lucide-react";
import { Button, Notice } from "@/components/ui";
import { authErrorMessage } from "./errors";

/** "Continue as guest": a temporary Free-plan account with no email or password. */
export function GuestSignIn() {
  const router = useRouter();
  const [over18, setOver18] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function continueAsGuest() {
    setLoading(true);
    setError(null);
    const res = await fetch("/api/auth/sign-in/anonymous", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ over18Confirmed: true }),
      credentials: "same-origin",
    }).catch(() => null);
    setLoading(false);
    if (!res || !res.ok) {
      const body = res ? await res.json().catch(() => ({})) : {};
      setError(
        authErrorMessage(res?.status ?? 0, body?.message, "Couldn't start a guest session."),
      );
      return;
    }
    router.push("/dashboard");
    router.refresh();
  }

  return (
    <div className="space-y-3 rounded-xl border border-sand-200 bg-white p-4">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <UserRound aria-hidden className="size-4 text-lavender-600" /> Just want to try it?
      </p>
      <p className="text-sm text-ink-500">
        Continue as a guest with the Free plan. Guest sessions are removed after a few days of
        inactivity; create an account any time to keep your history.
      </p>
      {error && <Notice tone="warning">{error}</Notice>}
      <label className="flex gap-3 text-sm">
        <input
          type="checkbox"
          checked={over18}
          onChange={(e) => setOver18(e.target.checked)}
          className="mt-0.5 size-5 shrink-0 accent-lavender-600"
        />
        <span>I confirm I am 18 or over and understand PsychCoach is a training simulation.</span>
      </label>
      <Button
        type="button"
        variant="secondary"
        className="w-full"
        disabled={!over18}
        loading={loading}
        onClick={continueAsGuest}
      >
        Continue as guest
      </Button>
    </div>
  );
}
