"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { Button, Field, Notice, inputClass } from "@/components/ui";
import { authErrorMessage } from "./errors";
import { NO_REAL_CLIENT_DATA_NOTICE } from "@psycoach/shared";

export function RegisterForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const password = String(form.get("password"));
    if (form.get("over18") !== "on")
      return setError("PsychCoach is for adults. Please confirm you are 18 or over.");
    if (form.get("terms") !== "on")
      return setError("Please confirm you understand PsychCoach is a training simulation.");
    if (password.length < 10) return setError("Use a password of at least 10 characters.");
    setLoading(true);
    setError(null);
    const { error } = await authClient.signUp.email({
      name: String(form.get("displayName")).trim(),
      email: String(form.get("email")).trim(),
      password,
      over18Confirmed: true,
    });
    setLoading(false);
    if (error) {
      setError(
        error.status === 422 || error.message?.toLowerCase().includes("exist")
          ? "An account with that email already exists. Try signing in."
          : authErrorMessage(error.status, error.message, "Registration failed. Please try again."),
      );
      return;
    }
    router.push("/dashboard");
    router.refresh();
  }

  return (
    <form method="post" onSubmit={onSubmit} className="space-y-5" noValidate>
      {error && <Notice tone="warning">{error}</Notice>}
      <Field id="displayName" label="Display name" hint="How PsychCoach will greet you.">
        <input
          id="displayName"
          name="displayName"
          required
          maxLength={60}
          autoComplete="nickname"
          className={inputClass}
        />
      </Field>
      <Field id="email" label="Email">
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          className={inputClass}
        />
      </Field>
      <Field id="password" label="Password" hint="At least 10 characters.">
        <input
          id="password"
          name="password"
          type="password"
          required
          minLength={10}
          autoComplete="new-password"
          className={inputClass}
          aria-describedby="password-hint"
        />
      </Field>
      <fieldset className="space-y-3 rounded-xl border border-sand-200 bg-sand-100/50 p-4 text-sm">
        <legend className="sr-only">Eligibility and acknowledgements</legend>
        <label className="flex gap-3">
          <input
            type="checkbox"
            name="over18"
            className="mt-0.5 size-5 shrink-0 accent-lavender-600"
            required
          />
          <span>I confirm I am 18 or over.</span>
        </label>
        <label className="flex gap-3">
          <input
            type="checkbox"
            name="terms"
            className="mt-0.5 size-5 shrink-0 accent-lavender-600"
            required
          />
          <span>
            I understand PsychCoach is an educational simulation, not therapy or supervision.{" "}
            {NO_REAL_CLIENT_DATA_NOTICE}{" "}
            <Link href="/privacy" className="text-lavender-600 underline">
              Privacy &amp; AI disclosure
            </Link>
            .
          </span>
        </label>
      </fieldset>
      <Button type="submit" loading={loading} className="w-full">
        Create account
      </Button>
      <p className="text-center text-sm text-ink-500">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-lavender-600 hover:underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}
