import { WorkflowError } from "@/core/workflow";
import { memberOf } from "@/server/auth";
import { isLive } from "@/server/db/pool";
import { answer, fail, readJson, sameOrigin } from "@/server/http";
import { inviteColleague, invitePerson } from "@/server/invitations";

export async function POST(req: Request) {
  if (!isLive()) return fail("error.notFound", 404);
  if (!sameOrigin(req)) return fail("error.forbidden", 403);
  return answer(async () => {
    const member = await memberOf(req);
    if (member?.actor.role !== "manager") throw new WorkflowError("error.forbidden");
    const body = (await readJson(req, 2_000)) as { role?: unknown; personId?: unknown; email?: unknown } | null;
    if (body?.role === "manager") return inviteColleague(member.org, body.email);
    return invitePerson(member.org, body?.role, body?.personId);
  });
}
