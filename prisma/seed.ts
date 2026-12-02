/**
 * Seeds the scenario catalogue from prisma/seed-data/scenarios/*.json.
 * Idempotent: a scenario's version is bumped (and a new immutable ScenarioVersion stored)
 * only when its content hash changes. Adding a scenario requires only a new JSON file.
 */
import { PrismaClient, type Prisma } from "@prisma/client";
import { loadScenarioFiles } from "./scenario-loader";
import { syncComplimentaryPremium } from "./complimentary";

const prisma = new PrismaClient();

async function main() {
  const scenarios = loadScenarioFiles();
  for (const { config, contentHash, file } of scenarios) {
    const existing = await prisma.scenario.findUnique({
      where: { slug: config.slug },
      include: { versions: { orderBy: { version: "desc" }, take: 1 } },
    });
    const json = config as unknown as Prisma.InputJsonValue;
    const columns = {
      title: config.title,
      summary: config.summary,
      category: config.category,
      difficulty: config.difficulty,
      accessTier: config.accessTier,
      scenarioConfig: json,
      published:
        !config.safetyNotes.sensitiveContent || config.safetyNotes.professionalReview.reviewed,
    };
    if (!existing) {
      await prisma.scenario.create({
        data: {
          slug: config.slug,
          version: 1,
          ...columns,
          versions: { create: { version: 1, config: json, contentHash } },
        },
      });
      console.log(`[seed] created ${config.slug} v1 (${file})`);
      continue;
    }
    if (existing.versions[0]?.contentHash === contentHash) {
      console.log(`[seed] unchanged ${config.slug} v${existing.version}`);
      continue;
    }
    const version = existing.version + 1;
    await prisma.$transaction([
      prisma.scenarioVersion.create({
        data: { scenarioId: existing.id, version, config: json, contentHash },
      }),
      prisma.scenario.update({ where: { id: existing.id }, data: { ...columns, version } }),
    ]);
    console.log(`[seed] updated ${config.slug} -> v${version}`);
  }
}

async function complimentary() {
  const r = await syncComplimentaryPremium(prisma, process.env.COMPLIMENTARY_PREMIUM_EMAILS);
  // Counts only: never log the email addresses themselves.
  console.log(
    `[seed] complimentary premium: ${r.granted} granted, ${r.revoked} revoked, ${r.pendingRegistration} not registered yet`,
  );
}

main()
  .then(complimentary)
  .catch((err) => {
    console.error("[seed] failed", err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
