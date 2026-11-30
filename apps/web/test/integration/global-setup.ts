import { execSync } from "node:child_process";
import path from "node:path";

export default function setup() {
  const url =
    process.env.TEST_DATABASE_URL ?? "postgresql://psycoach:psycoach@localhost:5432/psycoach_test";
  const root = path.resolve(import.meta.dirname, "../../../..");
  const env = { ...process.env, DATABASE_URL: url };
  // Non-destructive: apply pending migrations and upsert seed data. Tests create unique users,
  // so they don't depend on an empty database.
  execSync("npx prisma migrate deploy", { cwd: root, env, stdio: "pipe" });
  execSync("npx tsx prisma/seed.ts", { cwd: root, env, stdio: "pipe" });
}
