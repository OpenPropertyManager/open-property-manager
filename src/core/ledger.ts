import { refundOf } from "./papers";
import { dayOf } from "./time";
import type { Msg, State, Text } from "./types";

/** Everything that was charged, received and owed to contractors, one line each, for an accountant. */
export type LedgerLine = { on: string; type: "invoice" | "payment" | "bill" | "refund"; number: string; party: string; homeId?: string; what: Text; cents: number };

export function ledger(state: State, from: string, to: string): LedgerLine[] {
  const zone = state.settings.timeZone;
  const nameOf = (id?: string) => state.residents.find((r) => r.id === id)?.name ?? "";
  const lines: LedgerLine[] = [];
  for (const i of state.invoices) {
    const homeId = state.leases.find((l) => l.id === i.leaseId)?.homeId ?? state.residents.find((r) => r.id === i.residentId)?.homeId;
    const party = nameOf(i.residentId);
    // Rent counts in the month it is for.
    if (i.status !== "cancelled") for (const l of i.lines) lines.push({ on: `${i.month}-01`, type: "invoice", number: i.id, party, homeId, what: l.label, cents: l.cents });
    for (const p of i.payments ?? []) lines.push({ on: p.on, type: "payment", number: i.id, party, homeId, what: p.reference, cents: p.cents });
  }
  for (const b of state.bills) if (b.status === "approved" || b.status === "paid") {
    const job = state.tickets.find((t) => t.id === b.ticketId);
    lines.push({ on: dayOf(b.at, zone), type: "bill", number: b.reference, party: state.contractors.find((c) => c.id === b.contractorId)?.name ?? "", homeId: job?.homeId, what: job?.title ?? "", cents: -b.cents });
  }
  for (const s of state.settlements) if (s.refundedOn) {
    const lease = state.leases.find((l) => l.id === s.leaseId);
    lines.push({ on: s.refundedOn, type: "refund", number: s.id, party: nameOf(lease?.residentId), homeId: s.homeId, what: { k: "svc.one", p: { year: String(s.year) } } satisfies Msg, cents: -refundOf(s) });
  }
  return lines.filter((l) => l.on >= from && l.on <= to).sort((a, b) => a.on.localeCompare(b.on) || a.number.localeCompare(b.number));
}

/** A spreadsheet runs text that starts with = + - or @ as a formula, so that text gets a quote in front. */
const cell = (s: string, sep: string) => { const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; return /["\r\n]/.test(safe) || safe.includes(sep) ? `"${safe.replace(/"/g, '""')}"` : safe; };

export function ledgerCsv(state: State, lines: LedgerLine[], say: (text: Text) => string, comma: boolean): string {
  // Excel expects a semicolon where the decimal sign is a comma.
  const sep = comma ? ";" : ",";
  const amount = (cents: number) => (cents / 100).toFixed(2).replace(".", comma ? "," : ".");
  const head = (["ledger.date", "ledger.type", "ledger.number", "ledger.party", "ledger.homeCol", "ledger.what", "ledger.amount"] as const).map((k) => cell(say({ k }), sep));
  const rows = lines.map((l) => {
    const home = state.homes.find((h) => h.id === l.homeId);
    return [l.on, ...[say({ k: `ledger.${l.type}` }), l.number, l.party, home ? `${home.street} ${home.number}` : "", say(l.what)].map((x) => cell(x, sep)), amount(l.cents)].join(sep);
  });
  return `\uFEFF${[head.join(sep), ...rows].join("\r\n")}\r\n`;
}
