import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/app/app-shell";
import { Card, PageHeader } from "@/components/ui";
import {
  DeleteAccount,
  GuestAccount,
  PrivacySettings,
  ProfileSettings,
  SecuritySettings,
} from "@/components/settings/settings-forms";
import { requirePageUser } from "@/server/auth-helpers";
import { getMe } from "@/server/profile";
import { CRISIS_SIGNPOST } from "@psycoach/shared";

export const metadata: Metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requirePageUser("/settings");
  const me = await getMe(user.id);
  return (
    <AppShell user={user}>
      <PageHeader eyebrow="Settings" title="Profile, privacy and preferences" />
      <div className="space-y-6">
        <ProfileSettings me={me} />
        <PrivacySettings me={me} />
        {me.user.isGuest ? <GuestAccount /> : <SecuritySettings />}
        <Card className="text-sm text-ink-700">
          <h2 className="mb-2 font-semibold text-ink-900">About PsychCoach</h2>
          <p>
            PsychCoach is an educational simulation, not a therapy or crisis service.{" "}
            {CRISIS_SIGNPOST}
          </p>
          <p className="mt-2">
            <Link href="/privacy" className="text-lavender-600 underline">
              Privacy notice &amp; AI disclosure
            </Link>{" "}
            ·{" "}
            <Link href="/terms" className="text-lavender-600 underline">
              Terms
            </Link>
          </p>
        </Card>
        {!me.user.isGuest && <DeleteAccount />}
      </div>
    </AppShell>
  );
}
