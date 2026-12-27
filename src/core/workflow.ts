import { mayRun } from "./access";
import { refuse } from "./kit";
import { applyMoney, isMoney } from "./rules/money";
import { applyOffice } from "./rules/office";
import { applyPaper, isPaper } from "./rules/papers";
import { applyPeople, isPeople } from "./rules/people";
import { applyRepair, isRepair } from "./rules/repairs";
import { applyTalk, isTalk } from "./rules/talk";
import { toolsFor, type Context } from "./rules/tools";
import type { Command, State } from "./types";

/**
 * One pure function owns every change: (state, command, who and when) -> state.
 * Commands that are not allowed throw, whoever sends them. The browser demo and
 * the server run exactly this code. The rules themselves are in rules/, one file
 * per subject. A command without a rule doesn't compile.
 */
export function apply(state: State, command: Command, ctx: Context): State {
  if (!mayRun(state, ctx.actor, command)) refuse("error.forbidden");
  const tools = toolsFor(state, ctx);
  if (isTalk(command)) return applyTalk(state, command, tools);
  if (isRepair(command)) return applyRepair(state, command, tools);
  if (isPeople(command)) return applyPeople(state, command, tools);
  if (isMoney(command)) return applyMoney(state, command, tools);
  if (isPaper(command)) return applyPaper(state, command, tools);
  return applyOffice(state, command, tools);
}
