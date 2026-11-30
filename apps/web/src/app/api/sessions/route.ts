import { z } from "zod";
import { CreateSessionRequestSchema } from "@psycoach/shared";
import { requireUser } from "@/server/auth-helpers";
import { json, parseBody, route } from "@/server/http";
import { checkRateLimit } from "@/server/rate-limit";
import {
  createSession,
  deleteAllSessions,
  getSessionDetail,
  listSessions,
} from "@/server/sessions/service";

export const dynamic = "force-dynamic";

const ListQuery = z.object({
  status: z.enum(["ACTIVE", "COMPLETED"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const GET = route(async (req: Request) => {
  const user = await requireUser(req);
  const q = ListQuery.parse(Object.fromEntries(new URL(req.url).searchParams.entries()));
  return json({ sessions: await listSessions(user.id, q) });
});

export const POST = route(async (req: Request) => {
  const user = await requireUser(req);
  checkRateLimit("sessionCreate", user.id);
  const input = await parseBody(req, CreateSessionRequestSchema);
  const session = await createSession(user.id, input);
  return json({ session: await getSessionDetail(user.id, session.id) }, { status: 201 });
});

/** Deletes all of the user's sessions, transcripts and reports. */
export const DELETE = route(async (req: Request) => {
  const user = await requireUser(req);
  checkRateLimit("account", user.id);
  const deleted = await deleteAllSessions(user.id);
  return json({ deleted });
});
