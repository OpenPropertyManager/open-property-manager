import { WorkflowError } from "@/core/workflow";
import { memberOf } from "@/server/auth";
import { isLive } from "@/server/db/pool";
import { answer, fail, readJson, sameOrigin } from "@/server/http";
import { startPayment } from "@/server/payments";

export const maxDuration = 30;

export async function POST(req: Request) {
  if (!isLive()) return fail("error.notFound", 404);
  if (!sameOrigin(req)) return fail("error.forbidden", 403);
  return answer(async () => {
    const member = await memberOf(req);
    if (!member) throw new WorkflowError("error.forbidden");
    const body = (await readJson(req, 1000)) as { invoiceId?: unknown } | null;
    return startPayment(member, body?.invoiceId);
  });
}
