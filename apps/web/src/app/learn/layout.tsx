import { AppShell } from "@/components/app/app-shell";
import { MarketingHeader } from "@/components/marketing/header";
import { SiteFooter } from "@/components/brand";
import { getCurrentUser } from "@/server/auth-helpers";

export const dynamic = "force-dynamic";

export default async function LearnLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser().catch(() => null);
  if (user) return <AppShell user={user}>{children}</AppShell>;
  return (
    <div className="flex min-h-dvh flex-col">
      <MarketingHeader />
      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
