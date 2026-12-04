import Link from "next/link";
import type { ReactNode } from "react";
import { LogoMark } from "../brand";
import { SignOutButton } from "./sign-out-button";

/** Layout for the LAN-only admin panel. Visually distinct from the student app on purpose. */
export function AdminShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-sand-50">
      <header className="border-b border-navy-700 bg-navy-900 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link href="/admin" className="flex items-center gap-2 font-semibold">
            <LogoMark className="size-7" surface="dark" />
            PsychCoach admin
          </Link>
          <nav aria-label="Admin" className="flex gap-4 text-sm text-white/80">
            <Link href="/admin" className="hover:text-white">
              Users
            </Link>
            <Link href="/admin/scenarios" className="hover:text-white">
              Scenarios
            </Link>
            <Link href="/admin/audit" className="hover:text-white">
              Audit log
            </Link>
          </nav>
          <div className="ml-auto">
            <SignOutButton />
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-6xl px-4 py-8">
        {children}
      </main>
    </div>
  );
}
