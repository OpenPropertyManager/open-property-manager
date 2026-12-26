import { MAX_FILE } from "@/core/papers";
import { WorkflowError } from "@/core/workflow";
import { memberOf } from "@/server/auth";
import { isLive } from "@/server/db/pool";
import { mayStore, storeFile } from "@/server/files";
import { answer, fail, readBytes, sameOrigin } from "@/server/http";

export const maxDuration = 30;

export async function POST(req: Request) {
  if (!isLive()) return fail("error.notFound", 404);
  if (!sameOrigin(req)) return fail("error.forbidden", 403);
  return answer(async () => {
    const member = await memberOf(req);
    // Checked before reading, so nobody else can make the server read a large body.
    if (!member || !mayStore(member.actor)) throw new WorkflowError("error.forbidden");
    return storeFile(member, await readBytes(req, MAX_FILE));
  });
}
