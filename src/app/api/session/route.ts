import { memberOf } from "@/server/auth";
import { isLive } from "@/server/db/pool";
import { answer } from "@/server/http";
import { modelName } from "@/server/model-agent";

export const dynamic = "force-dynamic";
export const GET = (req: Request) =>
  answer(async () => (isLive() ? { mode: "live", model: modelName(), actor: (await memberOf(req))?.actor ?? null } : { mode: "demo", model: modelName() }));
