import { VoiceUsageRequestSchema } from "@psycoach/shared";
import { requireUser } from "@/server/auth-helpers";
import { json, parseBody, route } from "@/server/http";
import { checkRateLimit } from "@/server/rate-limit";
import { recordVoiceUsage } from "@/server/voice/service";

export const dynamic = "force-dynamic";

export const POST = route(async (req: Request) => {
  const user = await requireUser(req);
  checkRateLimit("voice", user.id);
  const input = await parseBody(req, VoiceUsageRequestSchema);
  return json(await recordVoiceUsage(user.id, input.sessionId, input.seconds));
});
