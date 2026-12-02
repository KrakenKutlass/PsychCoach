/** Maps auth API failures to messages that tell the user what actually went wrong. */
export function authErrorMessage(status: number, message: string | undefined, fallback: string) {
  if (status === 0) return "Can't reach PsychCoach. Check your connection and try again.";
  if (status === 429) return "Too many attempts. Please wait a few minutes and try again.";
  if (status === 403 && message?.toLowerCase().includes("origin"))
    return "This address isn't trusted by the server. Open PsychCoach using its configured address (APP_URL), or add this address to AUTH_TRUSTED_ORIGINS.";
  return message ?? fallback;
}
