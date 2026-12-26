import { refundOf } from "./papers";
import { dayOf } from "./time";
import type { Invoice, Statement, StatementLine, State } from "./types";

/**
 * Owner statements. Based on money that really came in: what renters paid, minus
 * approved repair bills and the management fee. Every payment and bill appears
 * on exactly one statement. When something changes afterwards, the published
 * statement stays as it was and the difference goes on the next one.
 */

export const statementTotal = (s: Pick<Statement, "lines">) => s.lines.reduce((sum, l) => sum + l.cents, 0);
export const sumOf = (s: Pick<Statement, "lines">, ...kinds: StatementLine["kind"][]) => s.lines.reduce((sum, l) => (kinds.includes(l.kind) ? sum + l.cents : sum), 0);

const homeOfInvoice = (state: Pick<State, "leases" | "residents">, i: Invoice) =>
  state.leases.find((l) => l.id === i.leaseId)?.homeId ?? state.residents.find((r) => r.id === i.residentId)?.homeId;

type Money = Pick<State, "owners" | "homes" | "leases" | "residents" | "invoices" | "bills" | "tickets" | "statements" | "settlements" | "settings">;

/** Everything up to the end of this month that is not on a statement yet. */
export function draftStatement(state: Money, ownerId: string, month: string): StatementLine[] {
  const owner = state.owners.find((o) => o.id === ownerId);
  if (!owner) return [];
  const homes = new Set(state.homes.filter((h) => h.ownerId === ownerId).map((h) => h.id));
  const settled = new Set(state.statements.flatMap((s) => s.lines.map((l) => l.ref)));
  const last = `${month}-31`;
  const now = (on: string) => on >= owner.since && on <= last;

  const lines: StatementLine[] = [];
  const exists = new Set<string>();
  for (const i of state.invoices) {
    const homeId = homeOfInvoice(state, i);
    for (const p of i.payments ?? []) {
      const ref = `${i.id}/${p.id}`;
      exists.add(ref);
      if (homeId && homes.has(homeId) && now(p.on) && !settled.has(ref)) lines.push({ kind: "rent", ref, homeId, on: p.on, label: { k: "stmt.rent", p: { id: i.id, name: state.residents.find((r) => r.id === i.residentId)?.name ?? "" } }, cents: p.cents });
    }
  }
  for (const b of state.bills) {
    const job = state.tickets.find((t) => t.id === b.ticketId);
    const on = dayOf(b.at, state.settings.timeZone);
    if ((b.status === "approved" || b.status === "paid") && job && homes.has(job.homeId) && now(on) && !settled.has(b.id)) lines.push({ kind: "cost", ref: b.id, homeId: job.homeId, on, label: { k: "stmt.cost", p: { title: job.title, id: b.reference } }, cents: -b.cents });
  }
  // Service costs a renter paid too much for go back to the renter.
  for (const s of state.settlements) {
    const ref = `refund:${s.id}`;
    if (s.refundedOn && homes.has(s.homeId) && now(s.refundedOn) && !settled.has(ref)) lines.push({ kind: "correction", ref, homeId: s.homeId, on: s.refundedOn, label: { k: "stmt.refund", p: { year: String(s.year) } }, cents: -refundOf(s) });
  }
  lines.sort((a, b) => a.on!.localeCompare(b.on!));
  // A payment that was undone after it was settled.
  for (const s of state.statements) {
    if (s.ownerId !== ownerId) continue;
    for (const l of s.lines) if (l.kind === "rent" && !exists.has(l.ref) && !settled.has(`undo:${l.ref}`)) lines.push({ kind: "correction", ref: `undo:${l.ref}`, homeId: l.homeId, label: { k: "stmt.undone", p: { line: l.label } }, cents: -l.cents });
  }
  const received = sumOf({ lines }, "rent", "correction");
  const fee = Math.round((received * owner.feeBp) / 10_000);
  if (fee) lines.push({ kind: "fee", ref: `fee:${ownerId}:${month}`, label: { k: "stmt.fee", p: { percent: String(owner.feeBp / 100) } }, cents: -fee });
  return lines;
}

/** The month before the current one, which is usually the one to settle. */
export function monthBefore(today: string): string {
  return new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 2, 1)).toISOString().slice(0, 7);
}

/** Owners who still have money or costs waiting from last month or before. */
export const statementsDue = (state: Money, today: string) => {
  const month = monthBefore(today);
  return state.owners.filter((o) => !o.archived && !state.statements.some((s) => s.ownerId === o.id && s.month >= month) && draftStatement(state, o.id, month).length > 0);
};
