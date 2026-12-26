import { say, formatDate, formatMoney } from "@/i18n/catalog";
import { validDate } from "./csv";
import { clip, find, isAmount, need, refuse, replace } from "./kit";
import { chargeFor, isFit, leaseStatus, rentAt, rentersOf } from "./rent";
import { hash, invoiceTotal } from "./text";
import { addDays, dayOf, daysBetween } from "./time";
import type { Actor, Command, Doc, FileRef, Inspection, Invoice, InvoiceLine, Lang, Lease, Settlement, ServiceCost, State, Template, Text } from "./types";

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
const MAX_TEXT = 20_000;
const MAX_PHOTOS = 6;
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

// ---- commands

type Tools = { actor: Actor; now: string; nextId: () => number; done: (patch: Partial<State>) => State };
type PaperCommand = Extract<Command, { type: `document.${string}` | `template.${string}` | `inspection.${string}` | `service.${string}` }>;
export const isPaper = (c: Command): c is PaperCommand => /^(document|template|inspection|service)\./.test(c.type);

export function applyPaper(state: State, command: PaperCommand, { actor, now, nextId, done }: Tools): State {
  const today = dayOf(now, state.settings.timeZone);
  const draft = (id: string) => { const i = find(state.inspections, id); return i.doneAt ? refuse("error.status") : i; };
  switch (command.type) {
    case "document.save": {
      const d = command.document;
      const old = d.id ? find(state.documents, d.id) : undefined;
      if (old?.signatures?.length) return refuse("error.signed");
      const renter = d.residentId ? find(state.residents, d.residentId) : undefined;
      const homeId = renter?.homeId ?? d.homeId;
      if (homeId) find(state.homes, homeId);
      if (d.expires && !validDate(d.expires)) return refuse("error.dates");
      const body = d.body?.trim() ? clip(d.body, MAX_TEXT) : undefined;
      if (!d.file && !body) return refuse("error.emptyDocument");
      if (d.sign && !renter) return refuse("error.signer");
      const lease = renter && state.leases.find((l) => rentersOf(l).includes(renter.id) && leaseStatus(l, today) !== "ended");
      const saved: Doc = {
        id: old?.id ?? `D-${nextId()}`, name: need(d.name, 120), kind: d.kind, homeId, residentId: renter?.id, at: old?.at ?? now, expires: d.expires || undefined,
        // Nobody can sign what they cannot see.
        shared: d.shared || d.sign, file: d.file && file(d.file), body, ...(d.sign && { signers: d.kind === "lease" && lease ? rentersOf(lease) : [renter!.id], signatures: [] }),
      };
      return done({ documents: old ? state.documents.map((x) => (x.id === saved.id ? saved : x)) : [saved, ...state.documents] });
    }
    case "document.remove":
      find(state.documents, command.documentId);
      return done({ documents: state.documents.filter((d) => d.id !== command.documentId) });
    case "document.sign": {
      const d = find(state.documents, command.documentId);
      if (!mustSign(d, actor.id)) return refuse("error.status");
      if (command.of !== fingerprint(d)) return refuse("error.changed");
      return done({ documents: replace(state.documents, d.id, { signatures: [...(d.signatures ?? []), { residentId: actor.id, name: need(command.name, 120), at: now, of: command.of }] }) });
    }
    case "template.save": {
      const t = command.template;
      if (t.id && !isBuiltIn(t.id)) find(state.templates, t.id);
      const saved: Template = { id: t.id ?? `P-${nextId()}`, name: need(t.name, 80), kind: t.kind, body: need(t.body, MAX_TEXT), sign: t.sign };
      return done({ templates: state.templates.some((x) => x.id === saved.id) ? replace(state.templates, saved.id, saved) : [...state.templates, saved] });
    }
    // Removing a changed example brings the original back.
    case "template.remove":
      return done({ templates: state.templates.filter((t) => t.id !== command.templateId) });

    case "inspection.start": {
      const home = find(state.homes, command.homeId);
      if (!validDate(command.on)) return refuse("error.dates");
      if (state.inspections.some((i) => i.homeId === home.id && !i.doneAt)) return refuse("error.inspectionOpen");
      const near = (l: Lease) => l.homeId === home.id && l.start <= addDays(command.on, 31) && (!l.end || l.end >= addDays(command.on, -31));
      const leases = state.leases.filter(near).sort((a, b) => (command.kind === "in" ? b.start.localeCompare(a.start) : a.start.localeCompare(b.start)));
      const renterIds = leases[0] ? rentersOf(leases[0]) : state.residents.filter((r) => r.homeId === home.id && r.status !== "moved_out").map((r) => r.id);
      const made: Inspection = {
        id: `V-${nextId()}`, homeId: home.id, renterIds, kind: command.kind, on: command.on, meters: {}, keys: "", note: "", signatures: [],
        items: [...home.rooms.map((r) => ({ id: r.id, name: r.name, note: "", photos: [] })), { id: "general", name: { k: "insp.general" }, note: "", photos: [] }],
      };
      return done({ inspections: [made, ...state.inspections] });
    }
    case "inspection.item": {
      const i = draft(command.inspectionId);
      find(i.items, command.itemId);
      if (command.photos.length > MAX_PHOTOS) return refuse("error.photos");
      const photos = command.photos.map((p) => (p.mime.startsWith("image/") ? file(p) : refuse("error.image")));
      return done({ inspections: replace(state.inspections, i.id, { items: replace(i.items, command.itemId, { condition: command.condition, note: clip(command.note, 1000), photos }) }) });
    }
    case "inspection.save": {
      const i = draft(command.inspectionId);
      if (!validDate(command.on)) return refuse("error.dates");
      const { electricity = "", gas = "", water = "" } = command.meters;
      return done({ inspections: replace(state.inspections, i.id, { on: command.on, meters: { electricity: clip(electricity, 30), gas: clip(gas, 30), water: clip(water, 30) }, keys: clip(command.keys, 200), note: clip(command.note, 1000) }) });
    }
    case "inspection.finish": {
      const i = draft(command.inspectionId);
      if (i.items.some((x) => !x.condition)) return refuse("error.rooms.open");
      return done({ inspections: replace(state.inspections, i.id, { doneAt: now }) });
    }
    case "inspection.reopen": {
      const i = find(state.inspections, command.inspectionId);
      if (!i.doneAt) return refuse("error.status");
      if (i.signatures.length) return refuse("error.signed");
      return done({ inspections: replace(state.inspections, i.id, { doneAt: undefined }) });
    }
    case "inspection.remove":
      draft(command.inspectionId);
      return done({ inspections: state.inspections.filter((i) => i.id !== command.inspectionId) });
    case "inspection.sign": {
      const i = find(state.inspections, command.inspectionId);
      if (i.signatures.some((s) => s.residentId === actor.id)) return refuse("error.status");
      const remark = clip(command.remark, 1000);
      return done({ inspections: replace(state.inspections, i.id, { signatures: [...i.signatures, { residentId: actor.id, name: need(command.name, 120), at: now, ...(remark && { remark }) }] }) });
    }

    case "service.settle": {
      const { year } = command;
      if (!command.costs.length || command.costs.length > 20) return refuse("error.required");
      const costs = command.costs.map((c) => {
        if (!isAmount(c.cents, 100_000_000) || !c.cents) return refuse("error.amount");
        const homeIds = [...new Set(c.homeIds)];
        if (!homeIds.length) return refuse("error.costHomes");
        homeIds.forEach((id) => find(state.homes, id));
        return { label: need(c.label, 60), cents: c.cents, homeIds };
      });
      const drafts = settlementDrafts(state, year, costs, today).filter((d) => command.advances.some((a) => a.leaseId === d.leaseId));
      if (!drafts.length || drafts.length !== new Set(command.advances.map((a) => a.leaseId)).size) return refuse("error.settle");
      const settlements: Settlement[] = [];
      const invoices: Invoice[] = [];
      for (const d of drafts) {
        const advanceCents = command.advances.find((a) => a.leaseId === d.leaseId)!.cents;
        if (!isAmount(advanceCents)) return refuse("error.amount");
        const s: Settlement = { id: `A-${nextId()}`, leaseId: d.leaseId, homeId: d.homeId, year, at: now, days: d.days, of: d.of, lines: d.lines, advanceCents };
        if (differenceOf(s) > 0) {
          const lines: InvoiceLine[] = [...s.lines.map((l) => ({ label: l.label, cents: l.cents })), ...(advanceCents ? [{ label: { k: "line.advance" as const, p: { year: String(year) } }, cents: -advanceCents }] : [])];
          const invoice: Invoice = { id: `F-${3000 + nextId()}`, residentId: d.lease.residentId, leaseId: d.leaseId, kind: "service", month: today.slice(0, 7), due: addDays(today, 30), lines, status: "open", remindedAt: [] };
          if (invoiceTotal(invoice) !== differenceOf(s)) return refuse("error.amount");
          invoices.push(invoice);
          s.invoiceId = invoice.id;
        }
        settlements.push(s);
      }
      return done({ settlements: [...settlements, ...state.settlements], invoices: invoices.length ? [...invoices, ...state.invoices] : state.invoices });
    }
    case "service.cancel": {
      const s = find(state.settlements, command.settlementId);
      const i = state.invoices.find((x) => x.id === s.invoiceId);
      if (s.refundedOn || (i && (i.payments?.length || i.status !== "open"))) return refuse("error.settled");
      return done({
        settlements: state.settlements.filter((x) => x.id !== s.id),
        invoices: i ? replace(state.invoices, i.id, { status: "cancelled", cancelled: { reason: { k: "inv.settlementOff" }, at: now } }) : state.invoices,
      });
    }
    case "service.refunded": {
      const s = find(state.settlements, command.settlementId);
      if (command.undo) {
        if (!s.refundedOn) return refuse("error.status");
        if (state.statements.some((x) => x.lines.some((l) => l.ref === `refund:${s.id}`))) return refuse("error.onStatement");
        return done({ settlements: replace(state.settlements, s.id, { refundedOn: undefined }) });
      }
      if (!refundOf(s) || s.refundedOn) return refuse("error.status");
      return done({ settlements: replace(state.settlements, s.id, { refundedOn: today }) });
    }
  }
}
