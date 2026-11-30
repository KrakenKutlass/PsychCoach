import { MeDTOSchema, UpdatePreferencesRequestSchema } from "@psycoach/shared";
import { requireUser } from "@/server/auth-helpers";
import { json, parseBody, route, validated } from "@/server/http";
import { checkRateLimit } from "@/server/rate-limit";
import { getMe, updateMe } from "@/server/profile";

export const dynamic = "force-dynamic";

export const GET = route(async (req: Request) => {
  const user = await requireUser(req);
  return json(validated(MeDTOSchema, await getMe(user.id)));
});

export const PATCH = route(async (req: Request) => {
  const user = await requireUser(req);
  checkRateLimit("account", user.id);
  const input = await parseBody(req, UpdatePreferencesRequestSchema);
  return json(validated(MeDTOSchema, await updateMe(user.id, input)));
});
