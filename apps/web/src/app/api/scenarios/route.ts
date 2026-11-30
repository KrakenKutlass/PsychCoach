import { ScenarioFiltersSchema } from "@psycoach/shared";
import { requireUser } from "@/server/auth-helpers";
import { getEntitlements } from "@/server/entitlements";
import { json, route } from "@/server/http";
import { listScenarioDTOs } from "@/server/scenarios";

export const dynamic = "force-dynamic";

export const GET = route(async (req: Request) => {
  const user = await requireUser(req);
  const params = Object.fromEntries(new URL(req.url).searchParams.entries());
  const filters = ScenarioFiltersSchema.parse(params);
  const ent = await getEntitlements(user.id);
  return json({ scenarios: await listScenarioDTOs(filters, ent.limits) });
});
