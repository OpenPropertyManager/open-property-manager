import { isLive } from "@/server/db/pool";
import { answer, fail, readJson, sameOrigin } from "@/server/http";
import { acceptInvitation, previewInvitation } from "@/server/invitations";

/** Without a password this only shows who the invitation is from. The token itself is the proof. */
export async function POST(req: Request) {
  if (!isLive()) return fail("error.notFound", 404);
  if (!sameOrigin(req)) return fail("error.forbidden", 403);
  return answer(async () => {
    const body = (await readJson(req, 2_000)) as { token?: unknown; password?: unknown; email?: unknown } | null;
    if (body?.password === undefined) return previewInvitation(body?.token);
    return { email: await acceptInvitation(body.token, body.password, body.email) };
  });
}
