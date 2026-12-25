import { AgentInputSchema } from "@/server/agent-input";
import { isLive } from "@/server/db/pool";
import { fail, ok, readJson, sameOrigin, visitorOf } from "@/server/http";
import { mayUseModel } from "@/server/limits";
import { modelName, modelTurn } from "@/server/model-agent";

export const maxDuration = 30;

/** Demo only: the browser keeps the data and asks for one agent turn. Any failure means the scripted agent answers. */
export async function POST(req: Request) {
  // With accounts, the server itself asks the model.
  if (isLive() || !modelName() || !sameOrigin(req)) return fail("error.forbidden", 403);
  const input = AgentInputSchema.safeParse(await readJson(req, 700_000));
  if (!input.success) return fail("error.required", 400);
  if (!mayUseModel(visitorOf(req))) return fail("error.busy", 429);
  const turn = await modelTurn(input.data);
  return turn ? ok(turn) : fail("error.unknown", 502);
}
