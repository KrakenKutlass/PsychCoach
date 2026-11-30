import { after } from "next/server";
import { requireUser } from "@/server/auth-helpers";
import { json, route } from "@/server/http";
import { runAssessment } from "@/server/assessment/service";
import { completeSession } from "@/server/sessions/service";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

/** Idempotent: repeated calls return the same completed session and a single assessment job. */
export const POST = route(async (req: Request, { params }: Ctx) => {
  const user = await requireUser(req);
  const { id } = await params;
  const { session, assessmentStatus } = await completeSession(user.id, id);
  if (assessmentStatus === "PENDING") after(() => runAssessment(id));
  return json({
    sessionId: session.id,
    status: session.status,
    completedAt: session.completedAt?.toISOString() ?? null,
    durationSeconds: session.durationSeconds,
    assessmentStatus,
  });
});
