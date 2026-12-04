import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { PlanVoiceCard, ScenarioSettingsCard } from "@/components/admin/scenario-settings";
import { Notice } from "@/components/ui";
import { requireAdminPage } from "@/server/admin/guard";
import { getPlanVoiceSettings, listAdminScenarios } from "@/server/admin/scenarios";
import { getVoiceProvider } from "@/server/voice/provider";

export const metadata: Metadata = { title: "Scenarios" };
export const dynamic = "force-dynamic";

export default async function AdminScenariosPage() {
  await requireAdminPage();
  const [scenarios, planVoice] = await Promise.all([listAdminScenarios(), getPlanVoiceSettings()]);
  const voiceConfigured = !!getVoiceProvider();
  return (
    <AdminShell>
      <h1 className="mb-2 font-serif text-3xl font-semibold">Scenarios</h1>
      <p className="mb-6 max-w-3xl text-sm text-ink-500">
        Choose how each scenario is offered. &quot;Default&quot; follows the scenario file, so new
        versions of a scenario keep your choices. Changes apply straight away. New scenarios are
        added as files in the codebase and appear here after the next deploy.
      </p>
      {!voiceConfigured && (
        <Notice tone="demo" className="mb-6" title="Live voice is not configured on this server">
          The voice switches below are saved, but students will not get voice until a voice provider
          is set up.
        </Notice>
      )}
      <div className="space-y-6">
        <PlanVoiceCard planVoice={planVoice} />
        {scenarios.map((s) => (
          <ScenarioSettingsCard key={s.id} row={s} />
        ))}
      </div>
    </AdminShell>
  );
}
