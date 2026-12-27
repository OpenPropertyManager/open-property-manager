import { mayRun, viewFor } from "@/core/access";
import { scriptedAgent, type AgentTurn } from "@/core/agent";
import { detectHazard } from "@/core/safety";
import type { Command, State } from "@/core/types";
import { apply, WorkflowError } from "@/core/workflow";
import type { Member } from "./auth";
import { json } from "./db/json";
import { changeState, readRev, readState } from "./db/store";
import { mayAct, mayUseModel } from "./limits";
import { modelName, modelTurn } from "./model-agent";

export type Live = { rev: number; state: State | null };

export async function currentState({ org, actor }: Member, known: number): Promise<Live> {
  if (known >= 0 && (await readRev(org)) === known) return { rev: known, state: null };
  const { state, rev } = await readState(org);
  return { rev, state: viewFor(state, actor) };
}

/** Asks the model before the transaction, so a slow answer never holds a lock. */
async function askModel({ org, actor }: Member, command: Command): Promise<AgentTurn | null> {
  if (!modelName() || (command.type !== "ticket.start" && command.type !== "ticket.say")) return null;
  const text = command.text.trim().slice(0, 1000);
  if (!text || command.choice === "reply.solved" || detectHazard(text)) return null;
  const { state } = await readState(org);
  if (!mayRun(state, actor, command)) return null; // refused properly inside the transaction
  const mine = viewFor(state, actor);
  const ticket = command.type === "ticket.say" ? mine.tickets.find((t) => t.id === command.ticketId) : undefined;
  if (ticket?.human || ticket?.status === "closed" || !mine.homes[0] || !mayUseModel(`${org}/${actor.id}`)) return null;
  return modelTurn({
    text, choice: command.choice, photo: command.photo, home: mine.homes[0], resident: mine.residents[0], entries: mine.entries, invoices: mine.invoices,
    ticket: ticket ?? { id: "", status: "intake", draft: null, messages: [], invoiceId: command.type === "ticket.start" ? command.invoiceId : undefined },
  });
}

const targetOf = (c: Command) => ("ticketId" in c && c.ticketId) || ("invoiceId" in c && c.invoiceId) || ("residentId" in c && c.residentId) || ("billId" in c && c.billId) || ("documentId" in c && c.documentId) || ("inspectionId" in c && c.inspectionId) || ("settlementId" in c && c.settlementId) || ("homeId" in c && c.homeId) || undefined;

export async function runCommand(member: Member, asked: Command): Promise<Live> {
  const command = JSON.parse(json(asked)) as Command;
  const { org, actor } = member;
  if (command.type === "settings.save" && !/^[^\s@]+@[^\s@]+$/.test(command.settings.email.trim())) throw new WorkflowError("error.required");
  if (actor.role !== "manager" && !mayAct(`${org}/${actor.role}/${actor.id}`, "photo" in command && Boolean(command.photo))) throw new WorkflowError("error.dayLimit");
  const turn = await askModel(member, command);
  const { state, rev } = await changeState(org, actor, { command: command.type, target: targetOf(command) }, (s) =>
    apply(s, command, { actor, now: new Date().toISOString(), agent: turn ? { respond: () => turn } : scriptedAgent }),
  );
  return { rev, state: viewFor(state, actor) };
}
