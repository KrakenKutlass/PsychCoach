import { VoiceTranscriptRequestSchema } from "@psycoach/shared";
import { requireUser } from "@/server/auth-helpers";
import { json, parseBody, route } from "@/server/http";
import { checkRateLimit } from "@/server/rate-limit";
import { appendTranscript } from "@/server/sessions/service";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

/** Persists text transcripts of voice turns. Raw audio is never sent here or stored. */
export const POST = route(async (req: Request, { params }: Ctx) => {
  const user = await requireUser(req);
  checkRateLimit("aiMessage", user.id);
  const { id } = await params;
  const input = await parseBody(req, VoiceTranscriptRequestSchema);
  return json({ messages: await appendTranscript(user.id, id, input.entries) }, { status: 201 });
});
