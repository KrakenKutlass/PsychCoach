import { PLAN_MARKETING } from "@psycoach/shared";
import { getEntitlements } from "@/server/entitlements";
import type { CurrentUser } from "@/server/auth-helpers";
import { AppNav } from "./app-nav";

export async function AppShell({
  user,
  children,
  wide,
}: {
  user: CurrentUser;
  children: React.ReactNode;
  wide?: boolean;
}) {
  const ent = await getEntitlements(user.id);
  return (
    <div className="min-h-dvh">
      <AppNav
        displayName={user.displayName}
        planName={PLAN_MARKETING[ent.plan].name}
        isGuest={user.isGuest}
      />
      <main id="main" className="lg:pl-64">
        <div
          className={
            wide
              ? "mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8"
              : "mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-10 lg:py-10"
          }
        >
          {children}
        </div>
      </main>
    </div>
  );
}
