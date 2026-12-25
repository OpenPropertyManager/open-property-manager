import { WorkflowError } from "@/core/workflow";
import { memberOf } from "@/server/auth";
import { isLive } from "@/server/db/pool";
import { answer, fail } from "@/server/http";
import { currentState } from "@/server/service";

export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  if (!isLive()) return fail("error.notFound", 404);
  return answer(async () => {
    const member = await memberOf(req);
    if (!member) throw new WorkflowError("error.forbidden");
    return currentState(member, Number(new URL(req.url).searchParams.get("rev") ?? -1));
  });
}
