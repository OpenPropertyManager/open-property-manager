/** On a server that keeps running, retries email and repeats emergencies every minute. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || !process.env.DATABASE_URL || !process.env.SMTP_URL) return;
  const { deliver } = await import("./server/mail");
  setInterval(() => void deliver(), 60_000).unref();
}
