import { auth } from "@/server/auth";
import { isLive } from "@/server/db/pool";
import { fail, sameOrigin } from "@/server/http";

/** Only these two: the library has more endpoints than this app needs. */
const OPEN = ["/api/auth/sign-in/email", "/api/auth/sign-out"];

export async function POST(req: Request) {
  if (!isLive() || !OPEN.includes(new URL(req.url).pathname)) return fail("error.notFound", 404);
  if (!sameOrigin(req)) return fail("error.forbidden", 403);
  return auth().handler(req);
}
