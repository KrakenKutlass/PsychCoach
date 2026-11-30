import { requireUser } from "@/server/auth-helpers";
import { getEntitlements } from "@/server/entitlements";
import { json, route } from "@/server/http";
import { getPublishedScenario, toDetailDTO } from "@/server/scenarios";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export const GET = route(async (req: Request, { params }: Ctx) => {
  const user = await requireUser(req);
  const { id } = await params;
  const [scenario, ent] = await Promise.all([getPublishedScenario(id), getEntitlements(user.id)]);
  return json({ scenario: toDetailDTO(scenario, ent.limits) });
});
