import { adminConfigIssue, isAdminMode } from "./config";

/**
 * Called from instrumentation.ts on server start (Node.js runtime only). The admin container
 * refuses to start without a usable preset login, so it never runs with a default or empty one.
 */
export function enforceAdminStartupConfig(): void {
  if (!isAdminMode()) return;
  const issue = adminConfigIssue();
  const ts = new Date().toISOString();
  if (issue) {
    console.error(
      JSON.stringify({
        ts,
        level: "error",
        event: "admin.config_invalid",
        message: `Admin panel cannot start: ${issue}`,
      }),
    );
    process.exit(1);
  }
  console.log(JSON.stringify({ ts, level: "info", event: "admin.mode_started" }));
}
