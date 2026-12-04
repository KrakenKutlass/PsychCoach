import { AdminScenarioSettingsRequest } from "@psycoach/shared";
import { json, parseBody, route } from "@/server/http";
import { requireAdmin } from "@/server/admin/guard";
import { listAdminScenarios, updateScenarioSettings } from "@/server/admin/scenarios";

type Ctx = { params: Promise<{ id: string }> };

/** Changes how a scenario is offered. null resets a setting to the scenario file's default. */
export const PATCH = route(async (req: Request, { params }: Ctx) => {
  requireAdmin(req);
  const { id } = await params;
  await updateScenarioSettings(id, await parseBody(req, AdminScenarioSettingsRequest));
  return json({ scenario: (await listAdminScenarios()).find((s) => s.id === id) ?? null });
});
