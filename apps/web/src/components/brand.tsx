import Link from "next/link";
import { TRAINING_DISCLAIMER } from "@psycoach/shared";

export function LogoMark({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="9" fill="#111a2e" />
      <path
        d="M9 19.5c0-4.7 3.1-8.5 7-8.5s7 3.8 7 8.5"
        fill="none"
        stroke="#a79de0"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="12.5" cy="21.5" r="2" fill="#3a9d95" />
      <circle cx="19.5" cy="21.5" r="2" fill="#e4ebf8" />
    </svg>
  );
}

export function Logo({ href = "/", tone = "dark" }: { href?: string; tone?: "dark" | "light" }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2.5 rounded-lg"
      aria-label="PsyCoach home"
    >
      <LogoMark />
      <span
        className={`font-serif text-xl font-semibold tracking-tight ${tone === "light" ? "text-white" : "text-ink-900"}`}
      >
        PsyCoach
      </span>
    </Link>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-sand-200 bg-sand-100/60">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-10 text-sm text-ink-500 sm:px-6 md:grid-cols-[2fr_1fr_1fr]">
        <div className="space-y-3">
          <Logo />
          <p className="max-w-md">{TRAINING_DISCLAIMER}</p>
        </div>
        <nav aria-label="Product" className="flex flex-col gap-2">
          <Link href="/pricing" className="hover:text-ink-900">
            Pricing
          </Link>
          <Link href="/learn" className="hover:text-ink-900">
            Learning centre
          </Link>
          <Link href="/login" className="hover:text-ink-900">
            Sign in
          </Link>
        </nav>
        <nav aria-label="Legal" className="flex flex-col gap-2">
          <Link href="/privacy" className="hover:text-ink-900">
            Privacy &amp; AI disclosure
          </Link>
          <Link href="/terms" className="hover:text-ink-900">
            Terms of use
          </Link>
        </nav>
      </div>
    </footer>
  );
}
