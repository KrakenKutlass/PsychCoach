import { after } from "next/server";
import { requireUser } from "@/server/auth-helpers";
import { HttpError, json, route } from "@/server/http";
import { checkRateLimit } from "@/server/rate-limit";
import { prisma } from "@/server/db";
import { ensureAssessmentJob, runAssessment } from "@/server/assessment/service";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

/** Triggers (or retries a failed) assessment. Never creates a duplicate job. */
export const POST = route(async (req: Request, { params }: Ctx) => {
  const user = await requireUser(req);
  checkRateLimit("assessment", user.id);
  const { id } = await params;
  const session = await prisma.session.findFirst({ where: { id, userId: user.id } });
  if (!session) throw new HttpError(404, "not_found", "Session not found.");
  if (session.status !== "COMPLETED")
    throw new HttpError(409, "session_active", "End the session before requesting feedback.");
  const job = await ensureAssessmentJob(id);
  if (job.status === "PENDING" || job.status === "FAILED") after(() => runAssessment(id));
  return json(
    { sessionId: id, status: job.status === "FAILED" ? "PENDING" : job.status },
    { status: 202 },
  );
});
