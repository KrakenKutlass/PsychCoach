import { Logo } from "../brand";
import { LinkButton } from "../ui";
import { getCurrentUser } from "@/server/auth-helpers";
import Link from "next/link";

export async function MarketingHeader() {
  const user = await getCurrentUser().catch(() => null);
  return (
    <header className="border-b border-sand-200/70 bg-sand-50/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
        <Logo />
        <nav aria-label="Primary" className="flex items-center gap-1 sm:gap-2">
          <Link
            href="/pricing"
            className="hidden rounded-lg px-3 py-2 text-sm text-ink-700 hover:text-ink-900 sm:inline-flex"
          >
            Pricing
          </Link>
          <Link
            href="/learn"
            className="hidden rounded-lg px-3 py-2 text-sm text-ink-700 hover:text-ink-900 sm:inline-flex"
          >
            Learn
          </Link>
          {user ? (
            <LinkButton href="/dashboard" size="sm">
              Open dashboard
            </LinkButton>
          ) : (
            <>
              <Link
                href="/login"
                className="rounded-lg px-3 py-2 text-sm text-ink-700 hover:text-ink-900"
              >
                Sign in
              </Link>
              <LinkButton href="/register" size="sm">
                Start free
              </LinkButton>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
