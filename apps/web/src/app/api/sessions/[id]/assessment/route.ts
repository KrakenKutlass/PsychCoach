import { AssessmentResponseSchema } from "@psycoach/shared";
import { requireUser } from "@/server/auth-helpers";
import { json, route, validated } from "@/server/http";
import { getAssessmentForUser } from "@/server/assessment/service";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export const GET = route(async (req: Request, { params }: Ctx) => {
  const user = await requireUser(req);
  const { id } = await params;
  return json(validated(AssessmentResponseSchema, await getAssessmentForUser(user.id, id)));
});
