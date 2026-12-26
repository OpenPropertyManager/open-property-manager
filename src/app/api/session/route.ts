import { memberOf } from "@/server/auth";
import { isLive } from "@/server/db/pool";
import { answer } from "@/server/http";
import { mailOn, stuckMail } from "@/server/mail";
import { modelName } from "@/server/model-agent";
import { paymentsOn } from "@/server/payments";

export const dynamic = "force-dynamic";
export const GET = (req: Request) =>
  answer(async () => {
    if (!isLive()) return { mode: "demo", model: modelName() };
    const member = await memberOf(req);
    const stuck = member?.actor.role === "manager" ? await stuckMail(member.org) : 0;
    return { mode: "live", mail: mailOn(), payments: paymentsOn(), stuck, model: modelName(), actor: member?.actor ?? null };
  });
