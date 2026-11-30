/**
 * DEVELOPMENT ONLY: grants a Premium subscription record to a user so Premium features can be
 * tested without Stripe. Refuses to run when NODE_ENV=production. This does not take payment.
 *   pnpm dev:grant-premium student@example.com
 */
import { PrismaClient } from "@prisma/client";

if (process.env.NODE_ENV === "production") {
  console.error("Refusing to grant premium in production.");
  process.exit(1);
}
const email = process.argv[2];
if (!email) {
  console.error("Usage: pnpm dev:grant-premium <email>");
  process.exit(1);
}
const prisma = new PrismaClient();
(async () => {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) throw new Error(`No user with email ${email}`);
  const currentPeriodEnd = new Date(Date.now() + 30 * 86400_000);
  await prisma.subscription.upsert({
    where: { userId: user.id },
    create: { userId: user.id, plan: "premium", status: "active", currentPeriodEnd },
    update: { plan: "premium", status: "active", currentPeriodEnd },
  });
  console.log(`Granted development Premium to ${email} until ${currentPeriodEnd.toISOString()}`);
})()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
