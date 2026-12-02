"use client";

import { useState } from "react";
import { api, ApiClientError } from "@/lib/api-client";
import { Button, Notice } from "../ui";

export function BillingActions({
  plan,
  configured,
  hasCustomer,
}: {
  plan: "free" | "premium";
  configured: boolean;
  hasCustomer: boolean;
}) {
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function go(path: string, key: string) {
    setLoading(key);
    setError(null);
    try {
      const { url } = await api<{ url: string }>(path, { method: "POST" });
      window.location.assign(url);
    } catch (e) {
      setError((e as ApiClientError).message);
      setLoading(null);
    }
  }
  if (!configured)
    return (
      <Notice tone="demo" title="Demo mode — payments not configured">
        Stripe credentials aren&apos;t set in this environment, so checkout and the customer portal
        are disabled. No payment can be taken and no plan change is simulated. For local testing of
        Premium features, an operator can run{" "}
        <code className="rounded bg-white px-1">pnpm dev:grant-premium &lt;email&gt;</code>.
      </Notice>
    );
  return (
    <div className="space-y-3">
      {error && <Notice tone="warning">{error}</Notice>}
      <div className="flex flex-wrap gap-2">
        {plan === "free" && (
          <Button
            variant="accent"
            loading={loading === "checkout"}
            onClick={() => go("/api/billing/checkout", "checkout")}
          >
            Upgrade to Premium
          </Button>
        )}
        {hasCustomer && (
          <Button
            variant="secondary"
            loading={loading === "portal"}
            onClick={() => go("/api/billing/portal", "portal")}
          >
            Manage subscription &amp; invoices
          </Button>
        )}
      </div>
      <p className="text-xs text-ink-500">
        Payments are handled securely by Stripe (test mode in development). PsychCoach never sees
        your card details.
      </p>
    </div>
  );
}
