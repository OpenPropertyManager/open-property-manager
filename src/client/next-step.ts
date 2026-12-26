import type { Actor, State, Ticket } from "@/core/types";
import { mustSign } from "@/core/papers";
import { needsTakeover, unanswered } from "@/core/text";
import type { Key } from "@/i18n/catalog";
import { adminTicketPath, chatPath, PATHS } from "@/lib/paths";

export type Step = { key: Key; params?: Record<string, string>; actor: Actor; path: string };

const manager: Actor = { role: "manager", id: "m1" };

function stepFor(t: Ticket, state: State): Step | null {
  const params = { id: t.id, name: state.contractors.find((c) => c.id === t.contractorId)?.name ?? "" };
  const tenant: Actor = { role: "tenant", id: t.residentId };
  const contractor: Actor = { role: "contractor", id: t.contractorId ?? "" };
  if (needsTakeover(t)) return { key: "demo.next.acknowledge", params, actor: manager, path: adminTicketPath(t.id) };
  switch (t.status) {
    case "intake": return t.draft?.ready ? { key: "demo.next.submit", params, actor: tenant, path: chatPath(t.id) } : null;
    case "awaiting_approval": if (!t.trade && !t.invoiceId) return { key: "demo.next.question", params, actor: manager, path: adminTicketPath(t.id) };
      return { key: t.trade ? "demo.next.offer" : "demo.next.invoice", params, actor: manager, path: t.trade ? adminTicketPath(t.id) : PATHS.admin.invoices };
    case "offered": return { key: "demo.next.accept", params, actor: contractor, path: `${PATHS.jobs}#${t.id}` };
    case "accepted": return { key: "demo.next.complete", params, actor: contractor, path: `${PATHS.jobs}#${t.id}` };
    case "awaiting_tenant": if (!t.residentId) return { key: "demo.next.confirm", params, actor: manager, path: adminTicketPath(t.id) };
      return { key: "demo.next.verify", params, actor: tenant, path: chatPath(t.id) };
    default: return null;
  }
}

/** The step that moves the visitor's own most recent story forward. */
export function nextStep(state: State): Step | null {
  const mine = state.tickets
    .filter((t) => t.status !== "closed" && !["T-103", "T-104"].includes(t.id))
    .sort((a, b) => Number(a.acknowledged) - Number(b.acknowledged) || b.updatedAt.localeCompare(a.updatedAt));
  for (const t of mine) {
    const step = stepFor(t, state);
    if (step) return step;
  }
  if (mine.length) return null;
  return { key: "demo.next.report", actor: { role: "tenant", id: "r1" }, path: PATHS.tenant };
}

/** How many things wait for this person. */
export function waitingFor(state: State, actor: Actor): number {
  if (actor.role === "manager") return state.tickets.filter((t) => t.status === "awaiting_approval" || needsTakeover(t) || unanswered(t)).length;
  if (actor.role === "contractor") return state.tickets.filter((t) => t.contractorId === actor.id && t.status === "offered").length;
  if (actor.role === "owner") return 0;
  return state.tickets.filter((t) => t.residentId === actor.id && (t.status === "awaiting_tenant" || Boolean(t.draft?.ready))).length;
}

/** What a renter still has to sign. */
export const toSign = (state: State, residentId: string): number =>
  state.documents.filter((d) => mustSign(d, residentId)).length + state.inspections.filter((i) => i.doneAt && i.renterIds.includes(residentId) && !i.signatures.some((s) => s.residentId === residentId)).length;
