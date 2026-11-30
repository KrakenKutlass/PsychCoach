"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import clsx from "clsx";
import {
  BookOpen,
  CreditCard,
  History,
  Home,
  Library,
  LineChart,
  LogOut,
  Menu,
  Settings,
  X,
} from "lucide-react";
import { Logo } from "../brand";
import { authClient } from "@/lib/auth-client";
import { NAV_ITEMS } from "./nav-items";

const ICONS = {
  home: Home,
  library: Library,
  history: History,
  progress: LineChart,
  learn: BookOpen,
  settings: Settings,
};

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <ul className="space-y-1">
      {NAV_ITEMS.map((item) => {
        const Icon = ICONS[item.icon];
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={clsx(
                "flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-white/10 text-white"
                  : "text-slate-400 hover:bg-white/5 hover:text-white",
              )}
            >
              <Icon aria-hidden className="size-4" />
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function AppNav({
  displayName,
  planName,
  isGuest,
}: {
  displayName: string;
  planName: string;
  isGuest: boolean;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const signOut = async () => {
    if (
      isGuest &&
      !window.confirm(
        "You're using a guest account. After signing out you can't sign back in to it. Sign out anyway?",
      )
    )
      return;
    await authClient.signOut();
    router.push("/login");
    router.refresh();
  };
  const footer = (
    <div className="space-y-3 border-t border-white/10 pt-4">
      {isGuest && (
        <Link
          href="/register"
          className="flex min-h-11 items-center justify-center rounded-xl bg-lavender-600 px-3 text-sm font-medium text-white hover:bg-lavender-500"
        >
          Create an account to keep your progress
        </Link>
      )}
      <Link
        href="/billing"
        className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm text-slate-400 hover:bg-white/5 hover:text-white"
      >
        <CreditCard aria-hidden className="size-4" />
        <span>
          Plan: <span className="text-white">{planName}</span>
        </span>
      </Link>
      <div className="flex items-center justify-between gap-2 px-3">
        <span className="truncate text-sm text-white" title={displayName}>
          {displayName}
          {isGuest && <span className="ml-1 text-slate-400">(guest)</span>}
        </span>
        <button
          onClick={signOut}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm text-slate-400 hover:text-white"
        >
          <LogOut aria-hidden className="size-4" /> Sign out
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside
        className="fixed inset-y-0 left-0 hidden w-64 flex-col bg-navy-950 p-5 lg:flex"
        aria-label="Main navigation"
      >
        <div className="mb-8">
          <Logo href="/dashboard" tone="light" />
        </div>
        <nav className="flex-1">
          <NavLinks />
        </nav>
        {footer}
      </aside>
      <div className="sticky top-0 z-30 flex items-center justify-between bg-navy-950 px-4 py-3 lg:hidden">
        <Logo href="/dashboard" tone="light" />
        <button
          onClick={() => setOpen(true)}
          className="inline-flex size-11 items-center justify-center rounded-xl text-white hover:bg-white/10"
          aria-label="Open menu"
          aria-expanded={open}
          aria-controls="mobile-nav"
        >
          <Menu aria-hidden className="size-5" />
        </button>
      </div>
      {open && (
        <div
          className="fixed inset-0 z-40 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
        >
          <div className="absolute inset-0 bg-navy-950/60" onClick={() => setOpen(false)} />
          <div
            id="mobile-nav"
            className="absolute inset-y-0 right-0 flex w-72 max-w-[85vw] flex-col bg-navy-950 p-5"
          >
            <div className="mb-6 flex justify-end">
              <button
                onClick={() => setOpen(false)}
                className="inline-flex size-11 items-center justify-center rounded-xl text-white hover:bg-white/10"
                aria-label="Close menu"
              >
                <X aria-hidden className="size-5" />
              </button>
            </div>
            <nav className="flex-1">
              <NavLinks onNavigate={() => setOpen(false)} />
            </nav>
            {footer}
          </div>
        </div>
      )}
    </>
  );
}
