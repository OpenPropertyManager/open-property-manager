import { createHash, timingSafeEqual } from "node:crypto";
import { isLive } from "@/server/db/pool";
import { answer, fail } from "@/server/http";
import { deliver } from "@/server/mail";

const digest = (s: string) => createHash("sha256").update(s).digest();

/** For serverless hosts, where nothing runs between requests: call this every minute with CRON_SECRET. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!isLive() || !secret) return fail("error.notFound", 404);
  if (!timingSafeEqual(digest(req.headers.get("authorization") ?? ""), digest(`Bearer ${secret}`))) return fail("error.forbidden", 403);
  return answer(async () => { await deliver(); return { ok: true }; });
}
