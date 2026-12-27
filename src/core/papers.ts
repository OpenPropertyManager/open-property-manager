import { say, formatDate, formatMoney } from "@/i18n/catalog";
import { isAmount, refuse } from "./kit";
import { chargeFor, isFit, leaseStatus, rentAt, rentersOf } from "./rent";
import { hash } from "./text";
import { addDays, daysBetween } from "./time";
import type { Doc, FileRef, Inspection, InvoiceLine, Lang, Lease, Settlement, ServiceCost, State, Template, Text } from "./types";

/** Documents and templates, inspections, and the yearly settlement of service costs. */

// ---- documents

/** What a renter may see: shared with them, asked to sign, or about their home in general. */
export function documentsOf(state: Pick<State, "documents" | "residents">, residentId: string): Doc[] {
  const me = state.residents.find((r) => r.id === residentId);
  return state.documents.filter((d) => d.shared && me && (d.residentId === me.id || d.signers?.includes(me.id) || (!d.residentId && d.homeId === me.homeId && me.status !== "moved_out")));
}
export const mustSign = (d: Doc, residentId: string) => Boolean(d.signers?.includes(residentId) && !d.signatures?.some((s) => s.residentId === residentId));
/** Changes when the text or the file changes, so nobody agrees to something they did not read. */
export const fingerprint = (d: Pick<Doc, "file" | "body">) => hash(JSON.stringify([d.file?.id ?? "", d.body ?? ""]));
export const signedByAll = (d: Doc) => Boolean(d.signers?.length && d.signers.every((id) => d.signatures?.some((s) => s.residentId === id)));

export const TEMPLATE_IDS = ["lease", "reference", "addendum"] as const;
const BUILT_IN: Template[] = [
  { id: "lease", name: { k: "tpl.lease" }, kind: "lease", body: { k: "tpl.lease.body" }, sign: true },
  { id: "reference", name: { k: "tpl.reference" }, kind: "letter", body: { k: "tpl.reference.body" }, sign: false },
  { id: "addendum", name: { k: "tpl.addendum" }, kind: "lease", body: { k: "tpl.addendum.body" }, sign: true },
];
/** The examples that come with the app, unless they were changed, and then your own. */
export const templatesOf = (state: Pick<State, "templates">): Template[] => [
  ...BUILT_IN.map((b) => state.templates.find((t) => t.id === b.id) ?? b),
  ...state.templates.filter((t) => !BUILT_IN.some((b) => b.id === t.id)),
];
export const isBuiltIn = (id: string) => BUILT_IN.some((b) => b.id === id);

export const FIELDS = ["renter", "renters", "email", "phone", "address", "postalCode", "city", "start", "end", "rent", "service", "total", "deposit", "dueDay", "landlord", "landlordAddress", "landlordEmail", "landlordPhone", "iban", "today"] as const;
const BLANK = "__________";

/** Fills in a template in one language. A field without a value stays a line to write on. */
export function fillTemplate(state: Pick<State, "residents" | "homes" | "leases" | "settings">, body: Text, residentId: string, lang: Lang, today: string): string {
  const r = state.residents.find((x) => x.id === residentId);
  const lease = state.leases.filter((l) => rentersOf(l).includes(residentId)).sort((a, b) => Number(leaseStatus(a, today) === "ended") - Number(leaseStatus(b, today) === "ended") || b.start.localeCompare(a.start))[0];
  const home = state.homes.find((h) => h.id === (lease?.homeId ?? r?.homeId));
  const s = state.settings;
  const money = (cents?: number) => (cents === undefined ? "" : formatMoney(cents, lang));
  const date = (d?: string) => (d ? formatDate(d, lang) : "");
  const rent = lease && rentAt(lease, today > lease.start ? today : lease.start);
  const values: Record<(typeof FIELDS)[number], string> = {
    renter: r?.name ?? "", renters: lease ? rentersOf(lease).map((id) => state.residents.find((x) => x.id === id)?.name).filter(Boolean).join(", ") : (r?.name ?? ""),
    email: r?.email ?? "", phone: r?.phone ?? "", address: home ? `${home.street} ${home.number}` : "", postalCode: home?.postalCode ?? "", city: home?.city ?? "",
    start: date(lease?.start), end: lease ? (lease.end ? date(lease.end) : say({ k: "tpl.noEnd" }, lang)) : "", rent: money(rent), service: money(lease?.serviceCents), total: money(lease && rent! + lease.serviceCents), deposit: money(lease?.depositCents), dueDay: lease ? String(lease.dueDay) : "",
    landlord: s.orgName, landlordAddress: s.address, landlordEmail: s.email, landlordPhone: s.phone, iban: s.iban?.replace(/(.{4})(?=.)/g, "$1 ") ?? "", today: date(today),
  };
  return say(body, lang).replace(/\{\{\s*(\w+)\s*\}\}/g, (all, name: string) => (Object.hasOwn(values, name) ? values[name as "renter"] || BLANK : all));
}

export const FILE_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
export const MAX_FILE = 4_000_000;
export const file = (f: FileRef): FileRef => (/^[\w-]{8,60}$/.test(f.id) && FILE_TYPES.includes(f.mime) && isAmount(f.size, MAX_FILE) ? { id: f.id, mime: f.mime, size: f.size } : refuse("error.file"));

// ---- inspections

/** The last finished move-in inspection before this one, to compare with. */
export const before = (state: Pick<State, "inspections">, i: Inspection) =>
  state.inspections.filter((x) => x.id !== i.id && x.homeId === i.homeId && x.kind === "in" && x.doneAt && x.on <= i.on).sort((a, b) => b.on.localeCompare(a.on))[0];
export const WORSE: Record<"good" | "fair" | "bad", number> = { good: 0, fair: 1, bad: 2 };

// ---- service costs

const usedOf = (s: Pick<Settlement, "lines">) => s.lines.reduce((sum, l) => sum + l.cents, 0);
/** Above zero: the renter pays extra. Below: the renter gets money back. */
export const differenceOf = (s: Pick<Settlement, "lines" | "advanceCents">) => usedOf(s) - s.advanceCents;
export const refundOf = (s: Pick<Settlement, "lines" | "advanceCents">) => Math.max(0, -differenceOf(s));

const isAdvance = (l: InvoiceLine): boolean => {
  if (l.service || typeof l.label === "string") return Boolean(l.service);
  const inner = l.label.k === "line.days" ? l.label.p?.line : l.label;
  return typeof inner === "object" && inner.k === "line.service";
};

export type SettlementDraft = Pick<Settlement, "leaseId" | "homeId" | "days" | "of" | "lines" | "advanceCents"> & {
  lease: Lease;
  /** Not every month has an invoice in the app, so part of the advance comes from the lease. */
  estimated: boolean;
  /** An invoice was corrected in that year, so the advance needs a look. */
  corrected: boolean;
  /** More than one lease ran in this home at the same time, so its share is divided. */
  shared: boolean;
};

/**
 * Splits the costs of a year over the homes they are for, and each share over
 * the days a lease ran. Days without a renter stay with the landlord, and days
 * with several leases in one home count for a part.
 */
export function settlementDrafts(state: Pick<State, "leases" | "invoices" | "settlements">, year: number, costs: ServiceCost[], today: string): SettlementDraft[] {
  if (!Number.isInteger(year) || year < 2000 || year > Number(today.slice(0, 4))) return [];
  const first = `${year}-01-01`;
  const last = `${year}-12-31`;
  const of = daysBetween(first, last) + 1;
  return state.leases.flatMap((lease) => {
    const from = lease.start > first ? lease.start : first;
    const to = lease.end && lease.end < last ? lease.end : last;
    // Only when the year is over for this renter: it ended, or they left.
    if (from > to || to >= today || state.settlements.some((s) => s.leaseId === lease.id && s.year === year)) return [];
    const days = daysBetween(from, to) + 1;
    const others = state.leases.filter((l) => l.id !== lease.id && l.homeId === lease.homeId && l.start <= to && (!l.end || (l.end >= from && l.end >= l.start)));
    let share = days;
    if (others.length) {
      share = 0;
      for (let day = from; day <= to; day = addDays(day, 1)) share += 1 / (1 + others.filter((l) => l.start <= day && (!l.end || l.end >= day)).length);
    }
    const lines = costs.filter((c) => c.homeIds.includes(lease.homeId) && c.cents > 0).map((c) => ({ label: c.label, total: c.cents, homes: c.homeIds.length, cents: Math.round((c.cents * share) / of / c.homeIds.length) }));
    const invoices = state.invoices.filter((i) => i.status !== "cancelled" && !i.kind && i.month.startsWith(`${year}-`) && (i.leaseId === lease.id || (!i.leaseId && i.rent && rentersOf(lease).includes(i.residentId))));
    const charged = invoices.flatMap((i) => i.lines).filter(isAdvance).reduce((s, l) => s + l.cents, 0);
    // Months from before the app was used: what the lease says.
    let missing = 0;
    for (let m = Number(from.slice(5, 7)); m <= Number(to.slice(5, 7)); m++) {
      const month = `${year}-${String(m).padStart(2, "0")}`;
      if (!invoices.some((i) => i.month === month)) missing += chargeFor(lease, month)?.lines.find((l) => l.service)?.cents ?? 0;
    }
    return [{
      lease, leaseId: lease.id, homeId: lease.homeId, days, of, lines, estimated: missing > 0, shared: others.length > 0,
      corrected: invoices.some((i) => i.lines.some((l) => l.cents < 0 && !isFit(l))),
      advanceCents: Math.max(0, charged + missing),
    }];
  });
}
