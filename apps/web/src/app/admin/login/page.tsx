import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { LogoMark } from "@/components/brand";
import { Card, Notice } from "@/components/ui";
import { AdminLoginForm } from "@/components/admin/admin-login-form";
import { adminConfigIssue, isAdminMode } from "@/server/admin/config";
import { isAdminSignedIn } from "@/server/admin/guard";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function AdminLoginPage() {
  if (!isAdminMode()) notFound();
  if (await isAdminSignedIn()) redirect("/admin");
  const issue = adminConfigIssue();
  return (
    <main id="main" className="flex min-h-dvh items-center justify-center bg-navy-900 px-4">
      <Card className="w-full max-w-sm">
        <div className="mb-6 flex items-center gap-3">
          <LogoMark className="size-9" />
          <div>
            <h1 className="font-semibold">PsychCoach admin</h1>
            <p className="text-sm text-ink-500">Local network access only</p>
          </div>
        </div>
        {issue ? (
          <Notice tone="warning" title="Admin login is not configured">
            {issue}
          </Notice>
        ) : (
          <AdminLoginForm />
        )}
      </Card>
    </main>
  );
}
