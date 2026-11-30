import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AppShell } from "@/components/app/app-shell";
import { SessionRoom } from "@/components/session/session-room";
import { requirePageUser } from "@/server/auth-helpers";
import { HttpError } from "@/server/http";
import { getScenarioVersionConfig } from "@/server/scenarios";
import { getSessionDetail } from "@/server/sessions/service";

export const metadata: Metadata = { title: "Practice session" };
export const dynamic = "force-dynamic";

export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePageUser(`/session/${id}`);
  const session = await getSessionDetail(user.id, id).catch((e) => {
    if (e instanceof HttpError && e.status === 404) notFound();
    throw e;
  });
  if (session.status !== "ACTIVE") redirect(`/sessions/${id}`);
  const config = await getScenarioVersionConfig(session.scenario.id, session.scenarioVersion);
  return (
    <AppShell user={user} wide>
      <SessionRoom
        initial={session}
        scenario={{
          briefing: config.briefing,
          objectives: config.learningObjectives.map((o) => ({ id: o.id, label: o.label })),
        }}
      />
    </AppShell>
  );
}
