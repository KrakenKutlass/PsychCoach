"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { Button, Field, Notice, inputClass } from "@/components/ui";

export function ForgotPasswordForm() {
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setLoading(true);
    await authClient.requestPasswordReset({
      email: String(form.get("email")),
      redirectTo: "/reset-password",
    });
    setLoading(false);
    // Same message whether or not the account exists (no account enumeration).
    setSent(true);
  }
  if (sent)
    return (
      <Notice title="Check your email">
        If an account exists for that address, we&apos;ve sent a link to reset your password. In
        local development the link is printed in the server console.
      </Notice>
    );
  return (
    <form method="post" onSubmit={onSubmit} className="space-y-5">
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
      <Button type="submit" loading={loading} className="w-full">
        Send reset link
      </Button>
      <p className="text-center text-sm">
        <Link href="/login" className="text-lavender-600 hover:underline">
          Back to sign in
        </Link>
      </p>
    </form>
  );
}

export function ResetPasswordForm() {
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get("token");
  const [error, setError] = useState<string | null>(
    params.get("error") ? "This reset link is invalid or has expired." : null,
  );
  const [loading, setLoading] = useState(false);
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const password = String(form.get("password"));
    if (password.length < 10) return setError("Use a password of at least 10 characters.");
    if (password !== String(form.get("confirm"))) return setError("Passwords don't match.");
    if (!token) return setError("This reset link is invalid or has expired.");
    setLoading(true);
    const { error } = await authClient.resetPassword({ newPassword: password, token });
    setLoading(false);
    if (error) return setError("This reset link is invalid or has expired.");
    router.push("/login?reset=success");
  }
  return (
    <form method="post" onSubmit={onSubmit} className="space-y-5">
      {error && <Notice tone="warning">{error}</Notice>}
      <Field id="password" label="New password" hint="At least 10 characters.">
        <input
          id="password"
          name="password"
          type="password"
          required
          minLength={10}
          autoComplete="new-password"
          className={inputClass}
        />
      </Field>
      <Field id="confirm" label="Confirm new password">
        <input
          id="confirm"
          name="confirm"
          type="password"
          required
          autoComplete="new-password"
          className={inputClass}
        />
      </Field>
      <Button type="submit" loading={loading} className="w-full">
        Update password
      </Button>
    </form>
  );
}
