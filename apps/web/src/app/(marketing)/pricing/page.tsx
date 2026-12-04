import type { Metadata } from "next";
import { Check } from "lucide-react";
import { PLAN_MARKETING } from "@psycoach/shared";
import { Badge, Card, LinkButton, Notice } from "@/components/ui";
import { isStripeConfigured } from "@/server/env";
import { effectivePlanLimits } from "@/server/entitlements";

export const metadata: Metadata = { title: "Pricing" };
export const dynamic = "force-dynamic";

export default async function PricingPage() {
  const limits = await effectivePlanLimits();
  const billing = isStripeConfigured();
  const premiumPrice = process.env.PREMIUM_PRICE_DISPLAY;
  const plans = [
    {
      id: "free" as const,
      price: "£0",
      cadence: "",
      details: [
        `${limits.free.monthlySessions} practice sessions per month`,
        `Up to ${limits.free.maxStudentMessagesPerSession} messages per session`,
        "Text practice",
      ],
      cta: { href: "/register", label: "Start free" },
    },
    {
      id: "premium" as const,
      price: premiumPrice ?? "See checkout",
      cadence: premiumPrice ? "per month" : "",
      details: [
        `${limits.premium.monthlySessions} practice sessions per month`,
        `Up to ${limits.premium.maxStudentMessagesPerSession} messages per session`,
        limits.premium.monthlyVoiceMinutes > 0
          ? `${limits.premium.monthlyVoiceMinutes} voice minutes per month (where available)`
          : "Text practice",
      ],
      cta: { href: "/billing", label: "Upgrade to Premium" },
    },
  ];
  return (
    <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6">
      <div className="mx-auto max-w-2xl text-center">
        <h1 className="font-serif text-4xl font-semibold tracking-tight">
          Simple, individual plans
        </h1>
        <p className="mt-3 text-ink-500">
          Start with an introductory scenario. Upgrade when you want the full library and detailed
          feedback.
        </p>
      </div>
      {!billing && (
        <Notice tone="demo" title="Demo mode" className="mx-auto mt-8 max-w-2xl">
          Payments are not configured in this environment, so upgrading is unavailable. Prices are
          set by the operator via Stripe.
        </Notice>
      )}
      <div className="mt-10 grid gap-6 md:grid-cols-2">
        {plans.map((p) => {
          const m = PLAN_MARKETING[p.id];
          const featured = p.id === "premium";
          return (
            <Card
              key={p.id}
              className={featured ? "border-lavender-400 ring-2 ring-lavender-100" : ""}
            >
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-2xl font-semibold">{m.name}</h2>
                {featured && <Badge tone="lavender">Full library</Badge>}
              </div>
              <p className="mt-1 text-sm text-ink-500">{m.tagline}</p>
              <p className="mt-6">
                <span className="font-serif text-4xl font-semibold">{p.price}</span>
                {p.cadence && <span className="ml-1 text-sm text-ink-500">{p.cadence}</span>}
              </p>
              <ul className="mt-6 space-y-2.5 text-sm">
                {[...m.features, ...p.details].map((f) => (
                  <li key={f} className="flex gap-2">
                    <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-teal-600" />
                    {f}
                  </li>
                ))}
              </ul>
              <LinkButton
                href={p.cta.href}
                variant={featured ? "accent" : "secondary"}
                className="mt-8 w-full"
              >
                {p.cta.label}
              </LinkButton>
            </Card>
          );
        })}
      </div>
      <p className="mx-auto mt-10 max-w-2xl text-center text-xs text-ink-500">
        Allowances are fair-use limits that keep AI costs sustainable; voice is never unlimited. You
        can cancel at any time from the billing page. PsychCoach is an educational simulation and
        does not certify clinical competence.
      </p>
    </div>
  );
}
