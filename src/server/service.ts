import { FILE_URL, mayRun, viewFor } from "@/core/access";
import { scriptedAgent, type HomeAgent } from "@/core/agent";
import { detectHazardIn } from "@/core/safety";
import type { Command, State } from "@/core/types";
import { WorkflowError } from "@/core/kit";
import { apply } from "@/core/workflow";
import type { Member } from "./auth";
import { json } from "./db/json";
import { changeState, readRev, readState } from "./db/store";
import { readFile } from "./files";
import { mayAct, mayUseModel } from "./limits";
import { modelName, modelTurn } from "./model-agent";

export type Live = { rev: number; state: State | null };

export async function currentState({ org, actor }: Member, known: number): Promise<Live> {
  if (known >= 0 && (await readRev(org)) === known) return { rev: known, state: null };
  const { state, rev } = await readState(org);
  return { rev, state: viewFor(state, actor) };
}

/** Asks the model before the transaction, so a slow answer never holds a lock. */
async function askModel(member: Member, command: Command): Promise<HomeAgent> {
  const { org, actor } = member;
  if (!modelName() || (command.type !== "ticket.start" && command.type !== "ticket.say")) return scriptedAgent;
  const text = command.text.trim().slice(0, 1000) || (command.photo ? "📷" : "");
  if (!text || command.choice === "reply.solved" || command.choice === "reply.toManager") return scriptedAgent;
  const { state } = await readState(org);
  if (!mayRun(state, actor, command)) return scriptedAgent; // refused properly inside the transaction
  const mine = viewFor(state, actor);
  const ticket = command.type === "ticket.say" ? mine.tickets.find((t) => t.id === command.ticketId) : undefined;
  if (ticket?.human || ticket?.status === "closed" || !mine.homes[0] || detectHazardIn(ticket?.messages ?? [], text, new Date().toISOString())) return scriptedAgent;
  if (!mayUseModel(`${org}/${actor.id}`)) return { ...scriptedAgent, by: "limit" };
  const seen = command.photo ? undefined : ticket?.messages.findLast((m) => m.photo)?.photo;
  const turn = await modelTurn({
    earlierPhoto: seen && (await asData(member, seen)), text, choice: command.choice, photo: command.photo, home: mine.homes[0], resident: mine.residents[0], entries: mine.entries, invoices: mine.invoices,
    ticket: ticket ?? { id: "", status: "intake", draft: null, messages: [], invoiceId: command.type === "ticket.start" ? command.invoiceId : undefined },
  });
  return turn ? { by: "model", respond: () => turn } : { ...scriptedAgent, by: "failed" };
}

/** Photos are stored as files; the model gets the picture itself. Without it, the conversation still goes on. */
async function asData(member: Member, photo: string): Promise<string | undefined> {
  if (!photo.startsWith(FILE_URL)) return photo;
  const file = await readFile(member, photo.slice(FILE_URL.length)).catch(() => null);
  return file ? `data:${file.mime};base64,${file.bytes.toString("base64")}` : undefined;
}

const targetOf = (c: Command) => ("ticketId" in c && c.ticketId) || ("invoiceId" in c && c.invoiceId) || ("residentId" in c && c.residentId) || ("billId" in c && c.billId) || ("documentId" in c && c.documentId) || ("inspectionId" in c && c.inspectionId) || ("settlementId" in c && c.settlementId) || ("homeId" in c && c.homeId) || undefined;

export async function runCommand(member: Member, asked: Command): Promise<Live> {
  const command = JSON.parse(json(asked)) as Command;
  const { org, actor } = member;
  if (command.type === "settings.save" && !/^[^\s@]+@[^\s@]+$/.test(command.settings.email.trim())) throw new WorkflowError("error.required");
  if (actor.role !== "manager" && !mayAct(`${org}/${actor.role}/${actor.id}`, "photo" in command && Boolean(command.photo))) throw new WorkflowError("error.dayLimit");
  const agent = await askModel(member, command);
  const { state, rev } = await changeState(org, actor, { command: command.type, target: targetOf(command) }, (s) =>
    apply(s, command, { actor, now: new Date().toISOString(), agent }),
  );
  return { rev, state: viewFor(state, actor) };
}
