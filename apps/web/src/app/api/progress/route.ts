import { ProgressDTOSchema } from "@psycoach/shared";
import { requireUser } from "@/server/auth-helpers";
import { json, route, validated } from "@/server/http";
import { getProgress } from "@/server/progress";

export const dynamic = "force-dynamic";

export const GET = route(async (req: Request) => {
  const user = await requireUser(req);
  return json(validated(ProgressDTOSchema, await getProgress(user.id)));
});
