import { statementsDue } from "./owners";
import { refundOf } from "./papers";
import { leaseStatus, monthTotals, rentersOf } from "./rent";
import { stalled } from "./followup";
import { needsTakeover, unanswered } from "./text";
import type { Repeat, State } from "./types";

/** When a repeating task comes back: the first time after today, on the same day of the month where possible. */
export function nextDue(due: string, repeat: Exclude<Repeat, "none">, today: string, on?: number): string {
  const step = { month: 1, quarter: 3, year: 12 }[repeat];
  const [y, m, last] = due.split("-").map(Number);
  const d = on ?? last;
  for (let n = 1; ; n++) {
    const days = new Date(Date.UTC(y, m + n * step, 0)).getUTCDate();
    const next = new Date(Date.UTC(y, m - 1 + n * step, Math.min(d, days))).toISOString().slice(0, 10);
    if (next > today) return next;
  }
}

/** Is someone living here, or about to? */
/** Why renters no longer get answers from the AI model: the last two answers of the past day came without it. */
export function modelTrouble(state: Pick<State, "tickets">, now: string): "failed" | "limit" | null {
  const since = new Date(Date.parse(now) - 864e5).toISOString();
  const [last, before] = state.tickets.flatMap((t) => t.messages.filter((m) => m.by && m.at >= since)).sort((a, b) => b.id - a.id);
  return last?.by && before && last.by !== "model" && before.by !== "model" ? last.by : null;
}

export const isLet = (state: Pick<State, "leases" | "residents">, homeId: string, today: string) =>
  state.leases.some((l) => l.homeId === homeId && leaseStatus(l, today) === "active") || state.residents.some((r) => r.homeId === homeId && r.status !== "moved_out");

/** The numbers a manager starts the day with. */
export function overview(state: State, today: string, now = `${today}T00:00:00Z`) {
  const plus = (days: number) => new Date(Date.parse(today) + days * 864e5).toISOString().slice(0, 10);
  const soon = plus(90);
  const waiting = state.tickets.filter((t) => t.status === "awaiting_approval");
  const repairs = state.tickets.filter((t) => t.trade && t.status !== "closed");
  const active = state.leases.filter((l) => leaseStatus(l, today) === "active");
  return {
    homes: state.homes.length,
    let: state.homes.filter((h) => isLet(state, h.id, today)).length,
    money: monthTotals(state, today.slice(0, 7), today),
    openRepairs: repairs.length,
    emergencies: state.tickets.filter(needsTakeover).length,
    approvals: waiting.filter((t) => t.trade && t.acknowledged).length,
    invoiceQuestions: state.invoices.filter((i) => i.status === "disputed").length,
    questions: waiting.filter((t) => !t.trade && !t.invoiceId).length,
    unanswered: state.tickets.filter((t) => unanswered(t) && t.status !== "awaiting_approval").length,
    stalled: state.tickets.filter((t) => stalled(t, now, state.settings.timeZone)).length,
    certificates: state.contractors.filter((c) => !c.archived && c.gasUntil && c.gasUntil <= plus(60)).length,
    unpaidBills: state.bills.filter((b) => b.status === "approved").length,
    bills: state.bills.filter((b) => b.status === "review").length,
    ending: active.filter((l) => l.end && l.end <= soon).length,
    withoutLease: state.residents.filter((r) => r.status !== "moved_out" && !state.leases.some((l) => rentersOf(l).includes(r.id) && leaseStatus(l, today) !== "ended")).length,
    requests: state.requests.filter((r) => !r.resolved).length,
    tasks: state.tasks.filter((t) => !t.done && t.due <= plus(7)).length,
    expiring: state.documents.filter((d) => d.expires && d.expires <= plus(60)).length,
    inspections: state.inspections.filter((i) => !i.doneAt).length,
    refunds: state.settlements.filter((s) => refundOf(s) > 0 && !s.refundedOn).length,
    statements: statementsDue(state, today).length,
  };
}

/** Rent per month, oldest first: what came in and what is still open. */
export function rentByMonth(state: Pick<State, "invoices">, today: string, months = 6) {
  const [y, m] = today.split("-").map(Number);
  return Array.from({ length: months }, (_, i) => new Date(Date.UTC(y, m - months + i, 1)).toISOString().slice(0, 7)).map((month) => {
    const { received, outstanding } = monthTotals(state, month, today);
    return { month, received, open: outstanding };
  });
}
