import { fold } from "./text";
import type { State, Text } from "./types";

/** Points a manager should look at before approving a contractor's bill. */
export function billChecks(state: State, billId: string): { ok: boolean; text: Text }[] {
  const bill = state.bills.find((b) => b.id === billId)!;
  const job = state.tickets.find((t) => t.id === bill.ticketId);
  const max = (job?.estimate?.[1] ?? 0) * 100;
  const twice = state.bills.some((b) => b.id !== bill.id && b.contractorId === bill.contractorId && fold(b.reference) === fold(bill.reference));
  return [
    bill.cents <= max ? { ok: true, text: { k: "check.withinEstimate" } } : { ok: false, text: { k: "check.overEstimate", p: { amount: `#eur:${bill.cents - max}` } } },
    job?.status === "closed" && job.contractorId === bill.contractorId ? { ok: true, text: { k: "check.confirmed" } } : { ok: false, text: { k: "check.notConfirmed" } },
    twice ? { ok: false, text: { k: "check.duplicate" } } : { ok: true, text: { k: "check.unique" } },
  ];
}
