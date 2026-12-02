import { after } from "next/server";
import { SendMessageRequestSchema, SendMessageResponseSchema } from "@psycoach/shared";
import { runAssessment } from "@/server/assessment/service";
import { requireUser } from "@/server/auth-helpers";
import { json, parseBody, route, validated } from "@/server/http";
import { checkRateLimit } from "@/server/rate-limit";
import { sendMessage } from "@/server/sessions/service";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export const POST = route(async (req: Request, { params }: Ctx) => {
  const user = await requireUser(req);
  checkRateLimit("aiMessage", user.id);
  const { id } = await params;
  const input = await parseBody(req, SendMessageRequestSchema);
  const result = await sendMessage(user.id, id, input);
  // The client walked out: the session is complete, so prepare feedback straight away.
  if (result.sessionEnded) after(() => runAssessment(id));
  return json(validated(SendMessageResponseSchema, result), { status: 201 });
});
