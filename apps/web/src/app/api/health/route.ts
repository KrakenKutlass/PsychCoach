import { HealthDTOSchema } from "@psycoach/shared";
import { prisma } from "@/server/db";
import { assessorInfo, simulatorInfo } from "@/server/ai/config";
import { getVoiceProvider } from "@/server/voice/provider";
import { isStripeConfigured } from "@/server/env";
import { json } from "@/server/http";

export const dynamic = "force-dynamic";

export async function GET() {
  let database: "ok" | "error" = "ok";
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    database = "error";
  }
  const sim = simulatorInfo();
  const voice = getVoiceProvider();
  const body = HealthDTOSchema.parse({
    status: database === "ok" ? "ok" : "degraded",
    version: process.env.APP_VERSION ?? "0.1.0",
    database,
    providers: {
      text: { provider: sim.provider, mock: sim.mock },
      assessment: assessorInfo(),
      voice: { provider: voice?.id ?? "none", configured: !!voice },
      billing: { configured: isStripeConfigured() },
    },
  });
  return json(body, { status: database === "ok" ? 200 : 503 });
}
