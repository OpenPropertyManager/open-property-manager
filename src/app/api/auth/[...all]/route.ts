import { auth } from "@/server/auth";
import { isLive } from "@/server/db/pool";
import { fail, readBytes, sameOrigin } from "@/server/http";
import { maySignIn, signInFailed } from "@/server/limits";

/** Only these two: the library has more endpoints than this app needs. */
const OPEN = ["/api/auth/sign-in/email", "/api/auth/sign-out"];

export async function POST(req: Request) {
  if (!isLive() || !OPEN.includes(new URL(req.url).pathname)) return fail("error.notFound", 404);
  if (!sameOrigin(req)) return fail("error.forbidden", 403);
  if (new URL(req.url).pathname !== OPEN[0]) return auth().handler(req);

  const body = (await readBytes(req, 2_000))?.toString("utf8") ?? "";
  let email = "";
  try { email = String((JSON.parse(body) as { email?: unknown } | null)?.email ?? "").trim().toLowerCase().slice(0, 160); } catch { /* the library answers */ }
  if (!maySignIn(email)) return fail("auth.tooOften", 429);
  const res = await auth().handler(new Request(req.url, { method: "POST", headers: req.headers, body }));
  if (res.status === 401) signInFailed(email);
  return res.status === 429 ? fail("error.busy", 429) : res; // one address of a visitor, for a minute
}
