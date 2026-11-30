import { requireUser } from "@/server/auth-helpers";
import { route } from "@/server/http";
import { checkRateLimit } from "@/server/rate-limit";
import { exportUserData } from "@/server/profile";

export const dynamic = "force-dynamic";

export const GET = route(async (req: Request) => {
  const user = await requireUser(req);
  checkRateLimit("account", user.id);
  const data = await exportUserData(user.id);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "content-type": "application/json",
      "content-disposition": `attachment; filename="psycoach-export.json"`,
      "cache-control": "no-store",
    },
  });
});
