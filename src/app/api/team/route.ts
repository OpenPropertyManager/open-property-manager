import { WorkflowError } from "@/core/workflow";
import { memberOf } from "@/server/auth";
import { isLive } from "@/server/db/pool";
import { answer, fail, readJson, sameOrigin } from "@/server/http";
import { listTeam, removeColleague } from "@/server/team";

export const dynamic = "force-dynamic";

async function manager(req: Request) {
  const member = await memberOf(req);
  if (member?.actor.role !== "manager") throw new WorkflowError("error.forbidden");
  return member;
}

export async function GET(req: Request) {
  if (!isLive()) return fail("error.notFound", 404);
  return answer(async () => listTeam(await manager(req)));
}

export async function DELETE(req: Request) {
  if (!isLive()) return fail("error.notFound", 404);
  if (!sameOrigin(req)) return fail("error.forbidden", 403);
  return answer(async () => {
    const member = await manager(req);
    const body = (await readJson(req, 1000)) as { id?: unknown } | null;
    return removeColleague(member, body?.id);
  });
}
