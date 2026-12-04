"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ApiClientError } from "@/lib/api-client";
import { Button, Field, Notice, inputClass } from "../ui";

export function AdminLoginForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setLoading(true);
    setError(null);
    try {
      await api("/api/admin/login", {
        method: "POST",
        json: { username: String(f.get("username")), password: String(f.get("password")) },
      });
      router.replace("/admin");
      router.refresh();
    } catch (err) {
      setError((err as ApiClientError).message);
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" method="post">
      {error && <Notice tone="warning">{error}</Notice>}
      <Field id="username" label="Username">
        <input
          id="username"
          name="username"
          autoComplete="username"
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
      <Button type="submit" loading={loading} className="w-full">
        Sign in
      </Button>
    </form>
  );
}
