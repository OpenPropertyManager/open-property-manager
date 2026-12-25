import { after } from "next/server";
import { WorkflowError } from "@/core/workflow";
import { memberOf } from "@/server/auth";
import { CommandSchema } from "@/server/command-schema";
import { isLive } from "@/server/db/pool";
import { answer, fail, readJson, sameOrigin } from "@/server/http";
import { deliver } from "@/server/mail";
import { runCommand } from "@/server/service";

export const maxDuration = 30;

export async function POST(req: Request) {
  if (!isLive()) return fail("error.notFound", 404);
  if (!sameOrigin(req)) return fail("error.forbidden", 403);
  return answer(async () => {
    const member = await memberOf(req);
    if (!member) throw new WorkflowError("error.forbidden");
    const command = CommandSchema.safeParse(await readJson(req, 1_000_000));
    if (!command.success) throw new WorkflowError("error.required");
    const result = await runCommand(member, command.data);
    after(deliver); // the answer does not wait for the mail server
    return result;
  });
}
