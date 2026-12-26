import { memberOf } from "@/server/auth";
import { isLive } from "@/server/db/pool";
import { answer } from "@/server/http";
import { mailOn } from "@/server/mail";
import { modelName } from "@/server/model-agent";
import { paymentsOn } from "@/server/payments";

export const dynamic = "force-dynamic";
export const GET = (req: Request) =>
  answer(async () => (isLive() ? { mode: "live", mail: mailOn(), payments: paymentsOn(), model: modelName(), actor: (await memberOf(req))?.actor ?? null } : { mode: "demo", model: modelName() }));
