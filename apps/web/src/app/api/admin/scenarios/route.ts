import { json, route } from "@/server/http";
import { requireAdmin } from "@/server/admin/guard";
import { getPlanVoiceSettings, listAdminScenarios } from "@/server/admin/scenarios";

export const GET = route(async (req: Request) => {
  requireAdmin(req);
  const [scenarios, planVoice] = await Promise.all([listAdminScenarios(), getPlanVoiceSettings()]);
  return json({ scenarios, planVoice });
});
