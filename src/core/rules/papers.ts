import { validDate } from "../csv";
import { clip, find, isAmount, need, refuse, replace } from "../kit";
import { differenceOf, file, fingerprint, isBuiltIn, mustSign, refundOf, settlementDrafts } from "../papers";
import { leaseStatus, rentersOf } from "../rent";
import { invoiceTotal } from "../text";
import { addDays } from "../time";
import type { Doc, Inspection, Invoice, InvoiceLine, Lease, Settlement, State, Template } from "../types";
import { isAbout, type CommandAbout, type Tools } from "./tools";

/** Documents and templates, inspections, and the yearly settlement of service costs. */

const MAX_TEXT = 20_000;
const MAX_PHOTOS = 6;

type PaperCommand = CommandAbout<"document" | "template" | "inspection" | "service">;
export const isPaper = isAbout("document", "template", "inspection", "service");

export function applyPaper(state: State, command: PaperCommand, { actor, now, today, nextId, done }: Tools): State {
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
