import { VoiceSessionRequestSchema, VoiceSessionResponseSchema } from "@psycoach/shared";
import { requireUser } from "@/server/auth-helpers";
import { json, parseBody, route, validated } from "@/server/http";
import { checkRateLimit } from "@/server/rate-limit";
import { createVoiceSession } from "@/server/voice/service";

export const dynamic = "force-dynamic";

/** Issues short-lived voice provider credentials to an authenticated user (never the API key). */
export const POST = route(async (req: Request) => {
  const user = await requireUser(req);
  checkRateLimit("voice", user.id);
  const input = await parseBody(req, VoiceSessionRequestSchema);
  return json(
    validated(VoiceSessionResponseSchema, await createVoiceSession(user.id, input.sessionId)),
  );
});
