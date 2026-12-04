/** Runs once when the server starts. See server/admin/startup.ts. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { enforceAdminStartupConfig } = await import("./server/admin/startup");
  enforceAdminStartupConfig();
}
