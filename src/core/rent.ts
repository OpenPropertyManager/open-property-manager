import { parseCsv, readAmount, validDate } from "./csv";
import { fold, hash, invoiceTotal } from "./text";
import { addDays, dayOf, daysBetween } from "./time";
import type { Invoice, InvoiceLine, Lease, Msg, PaymentRow, Settings, State } from "./types";

/** Leases, monthly charges, payments and matching them to a bank statement. Pure functions, like the rest of the core. */

export type LeaseStatus = "upcoming" | "active" | "ended";
export function leaseStatus(l: Pick<Lease, "start" | "end">, today: string): LeaseStatus {
  if (l.end && (l.end < today || l.end < l.start)) return "ended";
  return l.start > today ? "upcoming" : "active";
}

/** Everyone on the lease, the main renter first. */
export const rentersOf = (l: Pick<Lease, "residentId" | "coIds">) => [l.residentId, ...(l.coIds ?? [])];
/** Invoices of a renter, also the ones in the name of someone they rent with, since they moved in. */
export function invoicesOf(state: Pick<State, "invoices" | "leases" | "residents">, residentId: string): Invoice[] {
  const since = state.residents.find((r) => r.id === residentId)?.leaseStart.slice(0, 7) ?? "";
  const shared = new Set(state.leases.filter((l) => rentersOf(l).includes(residentId)).map((l) => l.id));
  return state.invoices.filter((i) => i.residentId === residentId || (i.leaseId && shared.has(i.leaseId) && i.month >= since));
}
/** The rent of a month, not a settlement of service costs. */
const isRent = (i: Invoice) => !i.kind && i.status !== "cancelled";

/** May a fee for paying late be added? Only once, after a reminder that it was late and the days that were given. */
export function lateFeeFor(settings: Settings, i: Invoice, now: string): number {
  const fee = settings.lateFeeCents ?? 0;
  const first = i.remindedAt.find((at) => dayOf(at, settings.timeZone) > i.due);
  if (!fee || !first || !isOverdue(i, dayOf(now, settings.timeZone)) || i.lines.some(isLateFee)) return 0;
  return Date.parse(now) - Date.parse(first) >= (settings.lateFeeDays ?? 14) * 864e5 ? fee : 0;
}
const isLateFee = (l: InvoiceLine) => typeof l.label !== "string" && l.label.k === "line.late";

export const paidCents = (i: Pick<Invoice, "payments">) => (i.payments ?? []).reduce((sum, p) => sum + p.cents, 0);
/** What is still owed. Below zero when a correction came after the payment. */
export const balanceOf = (i: Invoice) => (i.status === "cancelled" ? 0 - paidCents(i) : i.status === "paid" && !i.payments ? 0 : invoiceTotal(i) - paidCents(i));
export const isOverdue = (i: Invoice, today: string) => i.status === "open" && i.due < today;

const daysIn = (month: string) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();

export type Charge = { lease: Lease; month: string; due: string; days: number; of: number; lines: InvoiceLine[] };

/** The rent of a lease in a month (YYYY-MM), or on a day. */
export function rentAt(lease: Pick<Lease, "rentCents" | "increases">, when: string): number {
  const month = when.slice(0, 7);
  return (lease.increases ?? []).reduce((rent, i) => (i.from.slice(0, 7) <= month ? i.rentCents : rent), lease.rentCents);
}
export const raise = (cents: number, bp: number) => Math.round((cents * (10_000 + bp)) / 10_000);

export type IncreaseCheck = { lease: Lease; from: number; to: number; blocked?: Msg; warning?: Msg };

/** Leases that can get a rent increase from this month, with what a manager should know first. */
export function increaseChecks(state: Pick<State, "leases" | "invoices">, from: string, bp: number): IncreaseCheck[] {
  const month = from.slice(0, 7);
  const yearBefore = `${Number(from.slice(0, 4)) - 1}${from.slice(4)}`;
  return state.leases.filter((l) => l.start < from && (!l.end || l.end >= from)).map((lease) => {
    const now = rentAt(lease, month);
    const last = lease.increases?.at(-1);
    const blocked: Msg | undefined = last && last.from >= from ? { k: "raise.planned", p: { date: `#date:${last.from}` } }
      : state.invoices.some((i) => i.leaseId === lease.id && i.month >= month && isRent(i)) ? { k: "raise.charged" } : undefined;
    // Raising the rent more than once a year is not allowed in many places, so nobody does it by accident.
    const since = last?.from ?? lease.start;
    const warning: Msg | undefined = since > yearBefore ? { k: last ? "raise.recent" : "raise.new", p: { date: `#date:${since}` } } : undefined;
    return { lease, from: now, to: raise(now, bp), blocked, warning };
  });
}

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
    { label: label("line.rent"), cents: part(rentAt(lease, month)) },
    { label: label("line.service"), cents: part(lease.serviceCents), service: true },
  ].filter((l) => l.cents > 0);
  // Someone who moves in on the 20th cannot pay by the 1st.
  const due = `${month}-${String(Math.max(lease.dueDay, from)).padStart(2, "0")}`;
  return lines.length ? { lease, month, due, days, of, lines } : null;
}

/** A line that follows from a lease that became shorter or longer. */
export const isFit = (l: InvoiceLine) => typeof l.label !== "string" && l.label.k === "line.fit";

/**
 * Keeps invoices right when the first or last day of a lease changes after they
 * were made. Nothing is rewritten: the difference is a new line, so a renter
 * sees what changed. Invoices that were typed in by hand are left alone.
 */
export function fitInvoices(invoices: Invoice[], old: Lease, next: Lease, today: string, now: string): Invoice[] {
  if (old.start === next.start && old.end === next.end) return invoices;
  return invoices.map((i) => {
    if (i.leaseId !== old.id || i.rent || i.kind || i.status === "cancelled") return i;
    // Only the days change here. A new rent never changes an old invoice.
    const was = chargeFor(old, i.month), is = chargeFor({ ...old, start: next.start, end: next.end }, i.month);
    if (was?.days === is?.days) return i;
    if (!is && i.status === "open" && !i.payments?.length) return { ...i, status: "cancelled", cancelled: { reason: { k: "inv.leaseOff" }, at: now } };
    const centsOf = (c: Charge | null, service: boolean) => c?.lines.filter((l) => Boolean(l.service) === service).reduce((s, l) => s + l.cents, 0) ?? 0;
    const lines = [...i.lines];
    for (const service of [false, true]) {
      const full = centsOf(is, service);
      let cents = full - centsOf(was, service);
      // Never below nothing, and never more than the days that are rented now.
      if (cents < 0) cents = -Math.min(-cents, Math.max(0, invoiceTotal({ lines })));
      else cents = Math.min(cents, Math.max(0, full - i.lines.filter((l) => isRentLine(l) && Boolean(l.service) === service).reduce((s, l) => s + l.cents, 0)));
      if (cents) lines.push({ label: { k: "line.fit", p: { line: { k: service ? "line.service" : "line.rent" }, days: is?.days ?? 0, of: daysIn(i.month) } }, cents, ...(service && { service: true }) });
    }
    if (lines.length === i.lines.length) return i;
    const left = balanceOf({ ...i, lines, ...(i.status === "paid" && i.payments && { status: "open" }) });
    if (i.status === "open" && left <= 0) return { ...i, lines, status: "paid" };
    // More days than were paid for: open again, with time to pay.
    if (i.status === "paid" && i.payments && left > 0) return { ...i, lines, status: "open", due: i.due > addDays(today, 14) ? i.due : addDays(today, 14) };
    return { ...i, lines };
  });
}
const isRentLine = (l: InvoiceLine) => typeof l.label !== "string" && ["line.rent", "line.service", "line.days", "line.fit"].includes(l.label.k);

/** Charges that do not exist yet. Running a month twice never charges anyone twice. */
export function openCharges(state: Pick<State, "leases" | "invoices">, month: string): Charge[] {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return [];
  const made = state.invoices.filter((i) => i.month === month && isRent(i));
  // Rent that was typed in by hand counts too, also from before there was a lease.
  return state.leases.filter((l) => !made.some((i) => i.leaseId === l.id || (i.rent && !i.leaseId && i.residentId === l.residentId))).flatMap((l) => chargeFor(l, month) ?? []);
}

export function monthTotals(state: Pick<State, "invoices">, month: string, today: string) {
  const invoices = state.invoices.filter((i) => i.month === month && i.status !== "cancelled");
  const charged = invoices.reduce((s, i) => s + invoiceTotal(i), 0);
  const outstanding = invoices.reduce((s, i) => s + Math.max(0, balanceOf(i)), 0);
  // Overdue counts every month: old debts do not disappear when a new month starts.
  const late = state.invoices.filter((i) => isOverdue(i, today));
  return { charged, received: charged - outstanding, outstanding, overdue: late.reduce((s, i) => s + balanceOf(i), 0), late: late.length };
}

// ---- bank statement

/** Marks a payment that came in through a payment provider. */
export const ONLINE = "online:";
export const cleanIban = (s: string) => s.replace(/\s/g, "").toUpperCase();
/** The check digits of an account number, so a typing mistake is noticed. */
export function validIban(iban: string): boolean {
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
  let rest = 0;
  for (const c of iban.slice(4) + iban.slice(0, 4)) rest = Number(`${rest}${parseInt(c, 36)}`) % 97;
  return rest === 1;
}

export type BankLine = { bankId: string; on: string; cents: number; name: string; text: string; iban?: string };
export type BankFile = { error?: Msg; lines: BankLine[]; skipped: number };

const HEADERS = {
  date: ["date", "bookingdate", "transactiondate", "datum", "boekdatum", "transactiedatum", "tarih"],
  amount: ["amount", "bedrag", "bedrageur", "transactiebedrag", "tutar"],
  name: ["name", "payer", "counterparty", "description", "naam", "naamomschrijving", "naamtegenpartij", "tegenpartij", "ad", "gonderen"],
  text: ["reference", "description", "remittanceinformation", "details", "mededelingen", "omschrijving", "omschrijving1", "aciklama"],
  // Some banks spread what the payer typed over several columns.
  more: ["omschrijving2", "omschrijving3", "betalingskenmerk"],
  iban: ["iban", "tegenrekening", "tegenrekeningibanbban", "ibantegenpartij", "tegenrekeningiban", "counterpartyiban", "counterpartyaccount", "payeriban"],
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

export const MAX_BANK_ROWS = 2000;

/** Money that came in, from a CAMT.053 statement or the CSV download of a bank. */
export function readBankFile(text: string): BankFile {
  if (/^\s*(\uFEFF)?\s*</.test(text)) return readCamt(text);
  // MT940 and the tab file of ABN AMRO have no column names to go by.
  if (/^:(20|25|60F):/m.test(text) || /^\d{8,10}\t[A-Z]{3}\t\d{8}\t/.test(text)) return { error: { k: "import.otherFormat" }, lines: [], skipped: 0 };
  return readBankCsv(text);
}

const tags = (xml: string, name: string) => [...xml.matchAll(new RegExp(`<(?:[\\w-]+:)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${name}>`, "g"))].map((m) => m[1]);
const ENTITY: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const words = (xml = "") => xml.replace(/<[^>]*>/g, " ").replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, e: string) => {
  const code = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : e[0] === "#" ? Number(e.slice(1)) : NaN;
  return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : (ENTITY[e] ?? all);
}).replace(/\s+/g, " ").trim();

/** CAMT.053, the statement format every European bank can export. Reads what is booked, in euros. */
function readCamt(xml: string): BankFile {
  const entries = tags(xml, "Ntry");
  if (!entries.length) return { error: { k: "import.camt" }, lines: [], skipped: 0 };
  if (entries.length > MAX_BANK_ROWS) return { error: { k: "import.tooMany", p: { max: MAX_BANK_ROWS } }, lines: [], skipped: 0 };
  const euros = (part: string) => { const m = part.match(/<(?:[\w-]+:)?Amt\s[^>]*Ccy="(\w+)"[^>]*>\s*(\d+(?:\.\d+)?)\s*</); return m && m[1] === "EUR" ? Math.round(Number(m[2]) * 100) : null; };
  const lines: BankLine[] = [];
  const seen = new Map<string, number>();
  let skipped = 0;
  for (const entry of entries) {
    const details = tags(entry, "TxDtls");
    const own = details.length ? entry.slice(0, entry.search(/<(?:[\w-]+:)?NtryDtls/)) : entry;
    if (words(tags(own, "CdtDbtInd")[0]) !== "CRDT") continue;
    if (words(tags(own, "Sts")[0]) === "PDNG") continue; // not final yet
    const on = words(tags(own, "BookgDt")[0] ?? tags(own, "ValDt")[0]).slice(0, 10);
    const total = euros(own);
    if (!validDate(on) || !total) { skipped++; continue; }
    // One booking can hold several payments, each with its own payer. Only split it when the parts add up.
    const amounts = details.map(euros);
    const split = details.length > 1 && amounts.reduce<number>((s, c) => s + (c ?? 0), 0) === total;
    (split ? details : [details.length === 1 ? details[0] : entry]).forEach((tx, n) => {
      const cents = split ? amounts[n]! : total;
      const name = words(tags(tags(tx, "Dbtr")[0] ?? "", "Nm")[0]).slice(0, 120);
      const id = words(tags(tx, "EndToEndId")[0]);
      const text = [...tags(tx, "Ustrd"), ...tags(tags(tx, "Strd").join(""), "Ref"), ...(/^NOT ?PROVIDED$/i.test(id) ? [] : [id]), ...(details.length ? [] : tags(entry, "AddtlNtryInf"))].map(words).filter(Boolean).join(" ").slice(0, 200);
      const bank = words(tags(tx, "AcctSvcrRef")[0] ?? tags(own, "AcctSvcrRef")[0]);
      const key = `${bank}|${on}|${cents}|${plain(name)}|${plain(text)}`;
      const count = (seen.get(key) ?? 0) + 1;
      seen.set(key, count);
      const iban = cleanIban(words(tags(tags(tx, "DbtrAcct")[0] ?? "", "IBAN")[0]));
      lines.push({ bankId: hash(`${key}|${count}`), on, cents, name, text, ...(validIban(iban) && { iban }) });
    });
  }
  return { lines, skipped };
}

function readBankCsv(text: string): BankFile {
  const [head, ...body] = parseCsv(text);
  if (!head || !body.length) return { error: { k: "import.empty" }, lines: [], skipped: 0 };
  if (body.length > MAX_BANK_ROWS) return { error: { k: "import.tooMany", p: { max: MAX_BANK_ROWS } }, lines: [], skipped: 0 };
  const names = head.map(plain);
  const col = (keys: string[], not = -1) => { for (const k of keys) { const i = names.findIndex((n, x) => n === k && x !== not); if (i >= 0) return i; } return -1; };
  const at = { date: col(HEADERS.date), amount: col(HEADERS.amount), name: col(HEADERS.name), sign: col(HEADERS.sign), iban: col(HEADERS.iban), text: -1 };
  at.text = col(HEADERS.text, at.name);
  const more = HEADERS.more.map((k) => names.indexOf(k)).filter((i) => i >= 0 && i !== at.text && i !== at.name);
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
    const note = [at.text, ...more].map((i) => (r[i] ?? "").trim()).filter(Boolean).join(" ").slice(0, 200);
    const key = `${on}|${cents}|${plain(name)}|${plain(note)}`;
    const n = (seen.get(key) ?? 0) + 1; // two identical payments on one day are two payments
    seen.set(key, n);
    const iban = at.iban >= 0 ? cleanIban(r[at.iban] ?? "") : "";
    lines.push({ bankId: hash(`${key}|${n}`), on, cents, name, text: note, ...(validIban(iban) && { iban }) });
  }
  return { lines, skipped };
}

/** Everything after the first name. A single name is not specific enough, so it never matches. */
const surname = (name: string) => { const parts = fold(name).split(/[^a-z0-9]+/).filter((w) => w.length > 1).slice(1); return parts.length ? parts : ["?"]; };

export type Match = { line: BankLine; parts: { invoiceId: string; cents: number }[]; sure: boolean; why: Msg; known?: boolean };

/**
 * Finds the invoice each payment belongs to. `sure` only when the invoice number
 * is mentioned, or both the payer (by full name, or an account that paid before)
 * and the exact amount fit. Everything else is a
 * suggestion for a person to confirm.
 */
export function matchPayments(state: Pick<State, "invoices" | "residents" | "leases">, lines: BankLine[]): Match[] {
  const used = new Set(state.invoices.flatMap((i) => (i.payments ?? []).map((p) => p.bankId)));
  /** Accounts that paid for exactly one renter before. */
  const accounts = new Map<string, string | null>();
  for (const i of state.invoices) for (const p of i.payments ?? []) if (p.iban) accounts.set(p.iban, (accounts.get(p.iban) ?? i.residentId) === i.residentId ? i.residentId : null);
  const left = new Map(state.invoices.filter((i) => i.status !== "paid" && balanceOf(i) > 0).map((i) => [i.id, balanceOf(i)]));
  const owed = state.invoices.filter((i) => left.has(i.id)).sort((a, b) => a.month.localeCompare(b.month) || a.due.localeCompare(b.due));
  /** Money someone already recorded by hand or that came in online. Each can explain one line of the bank. */
  const typed = state.invoices.flatMap((i) => (i.payments ?? []).filter((p) => p.cents > 0 && !p.moved && (!p.bankId || p.bankId.startsWith(ONLINE))).map((p) => ({ i, p })));
  const already = (line: BankLine, mine: (i: Invoice) => boolean, days = true) => {
    const at = typed.findIndex(({ i, p }) => p.cents === line.cents && mine(i) && (!days || Math.abs(daysBetween(line.on, p.on)) <= 5));
    return at >= 0 && typed.splice(at, 1).length > 0;
  };
  const take = (parts: Match["parts"]) => parts.forEach((p) => left.set(p.invoiceId, left.get(p.invoiceId)! - p.cents));

  return [...lines].sort((a, b) => a.on.localeCompare(b.on)).map((line): Match => {
    if (used.has(line.bankId)) return { line, parts: [], sure: false, why: { k: "match.known" }, known: true };
    const found = (parts: Match["parts"], sure: boolean, why: Msg): Match => { take(parts); return { line, parts, sure, why }; };
    const free = owed.filter((i) => left.get(i.id)! > 0);
    const words = new Set(fold(`${line.name} ${line.text}`).split(/[^a-z0-9]+/));

    const numbers = new Set([...`${line.name} ${line.text}`.matchAll(/\bF-?(\d{3,})\b/gi)].map((m) => `F-${m[1]}`));
    const maybe: Match = { line, parts: [], sure: false, why: { k: "match.maybe" } };
    if (numbers.size && already(line, (i) => numbers.has(i.id), false)) return maybe;
    const named = free.filter((i) => numbers.has(i.id));
    if (named.length === 1 && line.cents <= left.get(named[0].id)!) return found([{ invoiceId: named[0].id, cents: line.cents }], true, { k: "match.number" });

    const known = line.iban && accounts.get(line.iban);
    const payers = known ? state.residents.filter((r) => r.id === known) : state.residents.filter((r) => { const parts = fold(r.name).split(/[^a-z0-9]+/).filter((w) => w.length > 1); return parts.length > 1 && parts.every((w) => words.has(w)); });
    if (payers.length === 1) {
      const ids = new Set(invoicesOf(state, payers[0].id).map((i) => i.id));
      if (already(line, (i) => ids.has(i.id))) return maybe;
      const mine = free.filter((i) => ids.has(i.id));
      const exact = mine.filter((i) => left.get(i.id) === line.cents);
      if (exact[0]) return found([{ invoiceId: exact[0].id, cents: line.cents }], true, { k: known ? "match.account" : "match.nameAmount" });
      const all = mine.reduce((s, i) => s + left.get(i.id)!, 0);
      if (mine.length > 1 && all === line.cents) return found(mine.map((i) => ({ invoiceId: i.id, cents: left.get(i.id)! })), true, { k: "match.several", p: { n: mine.length } });
      if (mine[0] && line.cents < left.get(mine[0].id)!) return found([{ invoiceId: mine[0].id, cents: line.cents }], false, { k: "match.part" });
      if (mine.length) {
        // More than the oldest invoice: the oldest first, and what is left over on the last one.
        let rest = line.cents;
        const parts: Match["parts"] = [];
        for (const i of mine) if (rest > 0) { const cents = Math.min(rest, left.get(i.id)!); parts.push({ invoiceId: i.id, cents }); rest -= cents; }
        parts.at(-1)!.cents += rest;
        return found(parts, false, rest ? { k: "match.over" } : { k: "match.several", p: { n: parts.length } });
      }
    }
    // "Hr P. de Vries e/o": the last name and the exact amount. Good enough to suggest.
    if (!payers.length) {
      const named = free.filter((i) => left.get(i.id) === line.cents && surname(state.residents.find((r) => r.id === i.residentId)?.name ?? "").every((w) => words.has(w)));
      if (named[0] && new Set(named.map((i) => i.residentId)).size === 1) return found([{ invoiceId: named[0].id, cents: line.cents }], false, { k: "match.surname" });
    }
    const same = free.filter((i) => left.get(i.id) === line.cents);
    if (same.length === 1 && !payers.length) return found([{ invoiceId: same[0].id, cents: line.cents }], false, { k: "match.amountOnly" });
    return { line, parts: [], sure: false, why: { k: "match.none" } };
  });
}

export const paymentRows = (m: Match): PaymentRow[] => m.parts.map((p) => ({ ...p, on: m.line.on, reference: `${m.line.name} ${m.line.text}`.trim().slice(0, 120), bankId: m.line.bankId, ...(m.line.iban && { iban: m.line.iban }) }));

/** A statement for the demo: one certain match, one part payment and one stranger. */
export function sampleStatement(state: Pick<State, "invoices" | "residents">, today: string): string {
  const owed = state.invoices.filter((i) => i.status === "open" && balanceOf(i) > 0);
  const rows = owed.slice(0, 2).map((i, n) => {
    const cents = n === 0 ? balanceOf(i) : Math.round(balanceOf(i) / 2);
    return [today, state.residents.find((r) => r.id === i.residentId)?.name ?? "", (cents / 100).toFixed(2), "Rent"].join(",");
  });
  return ["date,name,amount,reference", ...rows, `${today},Garden Centre Waterstad,42.00,Refund plants`, `${today},Energy supplier,-310.55,Stairwell`].join("\n");
}
