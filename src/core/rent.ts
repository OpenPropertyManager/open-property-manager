import { parseCsv, readAmount, validDate } from "./csv";
import { fold, invoiceTotal } from "./text";
import type { Invoice, InvoiceLine, Lease, Msg, PaymentRow, State } from "./types";

/** Leases, monthly charges, payments and matching them to a bank statement. Pure functions, like the rest of the core. */

export type LeaseStatus = "upcoming" | "active" | "ended";
export function leaseStatus(l: Pick<Lease, "start" | "end">, today: string): LeaseStatus {
  if (l.end && (l.end < today || l.end < l.start)) return "ended";
  return l.start > today ? "upcoming" : "active";
}

export const paidCents = (i: Pick<Invoice, "payments">) => (i.payments ?? []).reduce((sum, p) => sum + p.cents, 0);
/** What is still owed. Below zero when a correction came after the payment. */
export const balanceOf = (i: Invoice) => (i.status === "paid" && !i.payments ? 0 : invoiceTotal(i) - paidCents(i));
export const isOverdue = (i: Invoice, today: string) => i.status === "open" && i.due < today;

const daysIn = (month: string) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();

export type Charge = { lease: Lease; month: string; due: string; days: number; of: number; lines: InvoiceLine[] };

/** What one lease costs in one month. A month that is only partly rented is charged per day. */
export function chargeFor(lease: Lease, month: string): Charge | null {
  const of = daysIn(month);
  const first = `${month}-01`;
  const last = `${month}-${String(of).padStart(2, "0")}`;
  if (lease.start > last || (lease.end && (lease.end < first || lease.end < lease.start))) return null;
  const from = lease.start > first ? Number(lease.start.slice(8, 10)) : 1;
  const to = lease.end && lease.end < last ? Number(lease.end.slice(8, 10)) : of;
  const days = to - from + 1;
  const part = (cents: number) => Math.round((cents * days) / of);
  const label = (k: "line.rent" | "line.service"): Msg => (days === of ? { k } : { k: "line.days", p: { line: { k }, days, of } });
  const lines = [
    { label: label("line.rent"), cents: part(lease.rentCents) },
    { label: label("line.service"), cents: part(lease.serviceCents) },
  ].filter((l) => l.cents > 0);
  // Someone who moves in on the 20th cannot pay by the 1st.
  const due = `${month}-${String(Math.max(lease.dueDay, from)).padStart(2, "0")}`;
  return lines.length ? { lease, month, due, days, of, lines } : null;
}

/** Charges that do not exist yet. Running a month twice never charges anyone twice. */
export function openCharges(state: Pick<State, "leases" | "invoices">, month: string): Charge[] {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return [];
  const charged = new Set(state.invoices.filter((i) => i.month === month && i.leaseId).map((i) => i.leaseId));
  return state.leases.filter((l) => !charged.has(l.id)).flatMap((l) => chargeFor(l, month) ?? []);
}

export function monthTotals(state: Pick<State, "invoices">, month: string, today: string) {
  const invoices = state.invoices.filter((i) => i.month === month);
  const charged = invoices.reduce((s, i) => s + invoiceTotal(i), 0);
  const outstanding = invoices.reduce((s, i) => s + Math.max(0, balanceOf(i)), 0);
  // Overdue counts every month: old debts do not disappear when a new month starts.
  const late = state.invoices.filter((i) => isOverdue(i, today));
  return { charged, received: charged - outstanding, outstanding, overdue: late.reduce((s, i) => s + balanceOf(i), 0), late: late.length };
}

// ---- bank statement

export type BankLine = { bankId: string; on: string; cents: number; name: string; text: string };
export type BankFile = { error?: Msg; lines: BankLine[]; skipped: number };

const HEADERS = {
  date: ["date", "bookingdate", "transactiondate", "datum", "boekdatum", "transactiedatum", "tarih"],
  amount: ["amount", "bedrag", "bedrageur", "transactiebedrag", "tutar"],
  name: ["name", "payer", "counterparty", "description", "naam", "naamomschrijving", "naamtegenpartij", "tegenpartij", "ad", "gonderen"],
  text: ["reference", "description", "remittanceinformation", "details", "mededelingen", "omschrijving", "omschrijving1", "aciklama"],
  sign: ["afbij", "debitcredit", "creditdebit", "dc"],
};
const plain = (s: string) => fold(s).replace(/[^a-z0-9]/g, "");

function readDate(raw: string, monthFirst: boolean): string | null {
  const s = raw.trim();
  const ymd = s.match(/^(\d{4})[-/.]?(\d{2})[-/.]?(\d{2})/);
  const other = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  const [y, m, d] = ymd ? ymd.slice(1) : other ? [other[3], other[monthFirst ? 1 : 2], other[monthFirst ? 2 : 1]] : [];
  const day = y && `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  return day && validDate(day) ? day : null;
}

function hash(s: string) {
  let a = 0x811c9dc5, b = 0x1000193;
  for (let i = 0; i < s.length; i++) {
    a = Math.imul(a ^ s.charCodeAt(i), 0x01000193) >>> 0;
    b = Math.imul(b ^ s.charCodeAt(i), 0x5bd1e995) >>> 0;
  }
  return a.toString(36) + b.toString(36);
}

export const MAX_BANK_ROWS = 2000;

/** Money that came in, from the CSV download of a bank. Columns are recognised by their name. */
export function readBankFile(text: string): BankFile {
  const [head, ...body] = parseCsv(text);
  if (!head || !body.length) return { error: { k: "import.empty" }, lines: [], skipped: 0 };
  if (body.length > MAX_BANK_ROWS) return { error: { k: "import.tooMany", p: { max: MAX_BANK_ROWS } }, lines: [], skipped: 0 };
  const names = head.map(plain);
  const col = (keys: string[], not = -1) => { for (const k of keys) { const i = names.findIndex((n, x) => n === k && x !== not); if (i >= 0) return i; } return -1; };
  const at = { date: col(HEADERS.date), amount: col(HEADERS.amount), name: col(HEADERS.name), sign: col(HEADERS.sign), text: -1 };
  at.text = col(HEADERS.text, at.name);
  const missing = (["date", "amount", "name"] as const).filter((k) => at[k] < 0);
  if (missing.length) return { error: { k: "import.columns", p: { columns: missing.join(", ") } }, lines: [], skipped: 0 };

  // 12/25/2026 can only be month first; without such a date, day first is assumed and the preview shows it.
  const monthFirst = body.some((r) => Number((r[at.date] ?? "").match(/^\d{1,2}\/(\d{1,2})\/\d{4}/)?.[1] ?? 0) > 12);
  const lines: BankLine[] = [];
  const seen = new Map<string, number>();
  let skipped = 0;
  for (const r of body) {
    const on = readDate(r[at.date] ?? "", monthFirst);
    const read = readAmount(r[at.amount] ?? "");
    if (!on || read === null) { skipped++; continue; }
    const out = at.sign >= 0 && /^(af|d|debit|dbit)$/.test(plain(r[at.sign] ?? ""));
    const cents = out ? -Math.abs(read) : read;
    if (cents <= 0) continue; // money going out
    const name = (r[at.name] ?? "").trim().slice(0, 120);
    const note = (at.text >= 0 ? (r[at.text] ?? "") : "").trim().slice(0, 200);
    const key = `${on}|${cents}|${plain(name)}|${plain(note)}`;
    const n = (seen.get(key) ?? 0) + 1; // two identical payments on one day are two payments
    seen.set(key, n);
    lines.push({ bankId: hash(`${key}|${n}`), on, cents, name, text: note });
  }
  return { lines, skipped };
}

export type Match = { line: BankLine; parts: { invoiceId: string; cents: number }[]; sure: boolean; why: Msg; known?: boolean };

/**
 * Finds the invoice each payment belongs to. `sure` only when the invoice number
 * is mentioned, or both the payer and the exact amount fit. Everything else is a
 * suggestion for a person to confirm.
 */
export function matchPayments(state: Pick<State, "invoices" | "residents">, lines: BankLine[]): Match[] {
  const used = new Set(state.invoices.flatMap((i) => (i.payments ?? []).map((p) => p.bankId)));
  const left = new Map(state.invoices.filter((i) => i.status !== "paid" && balanceOf(i) > 0).map((i) => [i.id, balanceOf(i)]));
  const owed = state.invoices.filter((i) => left.has(i.id)).sort((a, b) => a.month.localeCompare(b.month) || a.due.localeCompare(b.due));
  const take = (parts: Match["parts"]) => parts.forEach((p) => left.set(p.invoiceId, left.get(p.invoiceId)! - p.cents));

  return [...lines].sort((a, b) => a.on.localeCompare(b.on)).map((line): Match => {
    if (used.has(line.bankId)) return { line, parts: [], sure: false, why: { k: "match.known" }, known: true };
    const found = (parts: Match["parts"], sure: boolean, why: Msg): Match => { take(parts); return { line, parts, sure, why }; };
    const free = owed.filter((i) => left.get(i.id)! > 0);
    const words = new Set(fold(`${line.name} ${line.text}`).split(/[^a-z0-9]+/));

    const numbers = new Set([...`${line.name} ${line.text}`.matchAll(/\bF-?(\d{3,})\b/gi)].map((m) => `F-${m[1]}`));
    const named = free.filter((i) => numbers.has(i.id));
    if (named.length === 1 && line.cents <= left.get(named[0].id)!) return found([{ invoiceId: named[0].id, cents: line.cents }], true, { k: "match.number" });

    const payers = state.residents.filter((r) => { const parts = fold(r.name).split(/[^a-z0-9]+/).filter((w) => w.length > 1); return parts.length > 1 && parts.every((w) => words.has(w)); });
    if (payers.length === 1) {
      const mine = free.filter((i) => i.residentId === payers[0].id);
      const exact = mine.filter((i) => left.get(i.id) === line.cents);
      if (exact[0]) return found([{ invoiceId: exact[0].id, cents: line.cents }], true, { k: "match.nameAmount" });
      const all = mine.reduce((s, i) => s + left.get(i.id)!, 0);
      if (mine.length > 1 && all === line.cents) return found(mine.map((i) => ({ invoiceId: i.id, cents: left.get(i.id)! })), true, { k: "match.several", p: { n: mine.length } });
      if (mine[0] && line.cents < left.get(mine[0].id)!) return found([{ invoiceId: mine[0].id, cents: line.cents }], false, { k: "match.part" });
    }
    const same = free.filter((i) => left.get(i.id) === line.cents);
    if (same.length === 1 && !payers.length) return found([{ invoiceId: same[0].id, cents: line.cents }], false, { k: "match.amountOnly" });
    return { line, parts: [], sure: false, why: { k: "match.none" } };
  });
}

export const paymentRows = (m: Match): PaymentRow[] => m.parts.map((p) => ({ ...p, on: m.line.on, reference: `${m.line.name} ${m.line.text}`.trim().slice(0, 120), bankId: m.line.bankId }));

/** A statement for the demo: one certain match, one part payment and one stranger. */
export function sampleStatement(state: Pick<State, "invoices" | "residents">, today: string): string {
  const owed = state.invoices.filter((i) => i.status === "open" && balanceOf(i) > 0);
  const rows = owed.slice(0, 2).map((i, n) => {
    const cents = n === 0 ? balanceOf(i) : Math.round(balanceOf(i) / 2);
    return [today, state.residents.find((r) => r.id === i.residentId)?.name ?? "", (cents / 100).toFixed(2), "Rent"].join(",");
  });
  return ["date,name,amount,reference", ...rows, `${today},Garden Centre Waterstad,42.00,Refund plants`, `${today},Energy supplier,-310.55,Stairwell`].join("\n");
}
