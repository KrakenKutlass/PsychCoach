import { UsageDTOSchema } from "@psycoach/shared";
import { requireUser } from "@/server/auth-helpers";
import { json, route, validated } from "@/server/http";
import { getUsageDTO } from "@/server/entitlements";

export const dynamic = "force-dynamic";

export const GET = route(async (req: Request) => {
  const user = await requireUser(req);
  return json(validated(UsageDTOSchema, await getUsageDTO(user.id)));
});
