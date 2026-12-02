"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { Button, Field, Notice, inputClass } from "@/components/ui";
import { authErrorMessage } from "./errors";

function safeNext(next: string | null) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setLoading(true);
    setError(null);
    const { error } = await authClient.signIn.email({
      email: String(form.get("email")),
      password: String(form.get("password")),
    });
    setLoading(false);
    if (error) {
      setError(
        error.status === 401
          ? "Email or password is incorrect."
          : authErrorMessage(error.status, error.message, "Sign-in failed. Please try again."),
      );
      return;
    }
    router.push(safeNext(params.get("next")));
    router.refresh();
  }

  return (
    <form method="post" onSubmit={onSubmit} className="space-y-5" noValidate>
      {params.get("reset") === "success" && (
        <Notice title="Password updated">You can now sign in with your new password.</Notice>
      )}
      {error && <Notice tone="warning">{error}</Notice>}
      <Field id="email" label="Email">
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          className={inputClass}
        />
      </Field>
      <Field id="password" label="Password">
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className={inputClass}
        />
      </Field>
      <div className="flex justify-end text-sm">
        <Link href="/forgot-password" className="text-lavender-600 hover:underline">
          Forgot your password?
        </Link>
      </div>
      <Button type="submit" loading={loading} className="w-full">
        Sign in
      </Button>
      <p className="text-center text-sm text-ink-500">
        New to PsychCoach?{" "}
        <Link href="/register" className="font-medium text-lavender-600 hover:underline">
          Create an account
        </Link>
      </p>
    </form>
  );
}
