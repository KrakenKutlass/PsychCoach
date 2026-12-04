import { AdminPlanVoiceRequest } from "@psycoach/shared";
import { json, parseBody, route } from "@/server/http";
import { requireAdmin } from "@/server/admin/guard";
import { getPlanVoiceSettings, setPlanVoiceSettings } from "@/server/admin/scenarios";

/** Plan-wide voice switches. The monthly allowance (env) still applies when switched on. */
export const PUT = route(async (req: Request) => {
  requireAdmin(req);
  await setPlanVoiceSettings(await parseBody(req, AdminPlanVoiceRequest));
  return json({ planVoice: await getPlanVoiceSettings() });
});
