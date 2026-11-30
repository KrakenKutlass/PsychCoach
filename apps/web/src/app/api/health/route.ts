import { HealthDTOSchema } from "@psycoach/shared";
import { prisma } from "@/server/db";
import { assessorInfo, providerIssues, simulatorInfo } from "@/server/ai/config";
import { getVoiceProvider } from "@/server/voice/provider";
import { isStripeConfigured } from "@/server/env";
import { json } from "@/server/http";

export const dynamic = "force-dynamic";

/** Liveness + configuration overview. Reports env var NAMES for misconfiguration, never values. */
export async function GET() {
  let database: "ok" | "error" = "ok";
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    database = "error";
  }
  let providers;
  let configError: string | undefined;
  try {
    const sim = simulatorInfo();
    const issues = providerIssues();
    const voice = getVoiceProvider();
    providers = {
      text: {
        provider: sim.provider,
        mock: sim.mock,
        ...(issues.text ? { issue: issues.text } : {}),
      },
      assessment: {
        ...assessorInfo(),
        ...(issues.assessment ? { issue: issues.assessment } : {}),
      },
      voice: { provider: voice?.id ?? "none", configured: !!voice },
      billing: { configured: isStripeConfigured() },
    };
  } catch (err) {
    configError = err instanceof Error ? err.message : "Invalid configuration";
    providers = {
      text: { provider: "unknown", mock: true },
      assessment: { provider: "unknown", mock: true },
      voice: { provider: "unknown", configured: false },
      billing: { configured: false },
    };
  }
  const ok = database === "ok" && !configError;
  const body = HealthDTOSchema.parse({
    status: ok ? "ok" : "degraded",
    version: process.env.APP_VERSION ?? "0.1.0",
    database,
    providers,
    ...(configError ? { configError } : {}),
  });
  return json(body, { status: ok ? 200 : 503 });
}
