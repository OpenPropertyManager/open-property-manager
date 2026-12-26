import { needsTakeover, slotText, unanswered } from "./text";
import { isFit, ONLINE, rentersOf } from "./rent";
import type { Invoice, Msg, Role, State } from "./types";

/**
 * Who should hear about a change. Compares the data before and after a command,
 * so a new command cannot forget to tell people. Messages say what happened and
 * link to the app; what people wrote stays in the app.
 */
export type Notice = {
  /** Without an id: every manager. */
  to: { role: Role; id?: string };
  subject: Msg;
  body: Msg;
  path: string;
  /** Repeated until someone takes over this ticket. */
  alarm?: string;
};

export function noticesFor(before: State, after: State): Notice[] {
  const notices: Notice[] = [];
  const homeOf = (id: string) => { const h = after.homes.find((x) => x.id === id); return h ? `${h.street} ${h.number}` : ""; };

  const tenants = (ids: string[]) => ids.map((id) => ({ role: "tenant" as const, id }));
  /** Everyone who has to know about an invoice. */
  const payers = (i: Invoice) => { const lease = after.leases.find((l) => l.id === i.leaseId); return tenants(lease ? [...new Set([i.residentId, ...rentersOf(lease)])] : [i.residentId]); };

  if (before.tickets !== after.tickets) {
    const old = new Map(before.tickets.map((t) => [t.id, t]));
    for (const t of after.tickets) {
      const was = old.get(t.id);
      if (was === t) continue;
      const p = { id: t.id, title: t.title, address: homeOf(t.homeId) };
      const renter = { role: "tenant" as const, id: t.residentId };
      const admin = { to: { role: "manager" as const }, path: `/dashboard/admin/tickets/view?id=${t.id}` };
      const chat = `/dashboard/chat?ticket=${t.id}`;
      const told = notices.length;
      // Whoever typed it in does not need an email about it.
      const byOffice = t.events.at(-1)?.by === "manager";
      if (needsTakeover(t) && !(was && needsTakeover(was))) notices.push({ ...admin, alarm: t.id, subject: { k: "mail.emergency", p }, body: { k: "mail.emergencyText", p } });
      else if (t.status !== was?.status) {
        if (byOffice && t.status === "awaiting_approval") { /* the manager did it */ }
        else if (t.status === "awaiting_approval" && was?.status === "offered" && t.declinedBy.length > was.declinedBy.length) notices.push({ ...admin, subject: { k: "mail.declined", p }, body: { k: "mail.declinedText", p } });
        else if (t.status === "awaiting_approval" && was?.status === "awaiting_tenant") notices.push({ ...admin, subject: { k: "mail.reopened", p }, body: { k: "mail.reopenedText", p } });
        else if (t.status === "awaiting_approval" && was?.status === "accepted" && t.declinedBy.length > was.declinedBy.length) notices.push({ ...admin, subject: { k: "mail.declined", p }, body: { k: "mail.declinedText", p } });
        else if (t.status === "awaiting_approval" && was?.status !== "offered" && was?.status !== "accepted" && t.events[0]?.by !== "manager") notices.push({ ...admin, subject: { k: t.trade ? "mail.newRepair" : "mail.newQuestion", p }, body: { k: "mail.newText", p } });
        else if (t.status === "offered") notices.push({ to: { role: "contractor", id: t.contractorId }, path: "/dashboard/jobs", subject: { k: "mail.offer", p }, body: { k: "mail.offerText", p } });
        else if (t.status === "accepted") {
          const when = { ...p, when: slotText(t.slotId, t.visitOn), name: after.contractors.find((c) => c.id === t.contractorId)?.name ?? "" };
          notices.push({ to: renter, path: chat, subject: { k: "mail.booked", p: when }, body: { k: "mail.bookedText", p: when } });
        } else if (t.status === "awaiting_tenant" && !t.residentId) notices.push({ ...admin, subject: { k: "mail.check", p }, body: { k: "mail.checkText", p } });
        else if (t.status === "awaiting_tenant") notices.push({ to: renter, path: chat, subject: { k: "mail.check", p }, body: { k: "mail.checkText", p } });
      }
      // One email until someone answers, not one for every message.
      if (notices.length === told && unanswered(t) && !(was && unanswered(was))) notices.push({ ...admin, subject: { k: "mail.renterWrote", p }, body: { k: "mail.renterWroteText", p } });
      if (notices.length === told && was?.urgency === "routine" && t.urgency === "urgent" && t.events.at(-1)?.by === "agent" && t.status !== "intake") notices.push({ ...admin, subject: { k: "mail.raised", p }, body: { k: "mail.raisedText", p } });
      const fresh = t.messages.slice(was?.messages.length ?? 0);
      // Closing by a manager and answers to invoice questions arrive as an update in the chat.
      const closedByOffice = t.status === "closed" && was && was.status !== "closed" && t.events.at(-1)?.by === "manager";
      if (closedByOffice || fresh.some((m) => m.from === "manager")) notices.push({ to: renter, path: chat, subject: { k: "mail.message", p }, body: { k: "mail.messageText", p } });
      // The visit moved, or is off while someone else is found.
      if (was?.status === "accepted" && t.status === "accepted" && t.visitOn !== was.visitOn) {
        const when = { ...p, when: slotText(t.slotId, t.visitOn), name: after.contractors.find((c) => c.id === t.contractorId)?.name ?? "" };
        notices.push({ to: renter, path: chat, subject: { k: "mail.booked", p: when }, body: { k: "mail.bookedText", p: when } });
      }
      if (was?.status === "accepted" && t.status === "awaiting_approval") notices.push({ to: renter, path: chat, subject: { k: "mail.visitOff", p }, body: { k: "mail.visitOffText", p } });
      if (t.status === "awaiting_approval" && was?.contractorId && (was.status === "offered" || was.status === "accepted") && !(t.declinedBy.length > was.declinedBy.length)) notices.push({ to: { role: "contractor", id: was.contractorId }, path: "/dashboard/jobs", subject: { k: "mail.cancelled", p }, body: { k: "mail.cancelledText", p } });
      // Whoever was coming should not stand at the door.
      if (closedByOffice && t.contractorId && (was.status === "accepted" || was.status === "offered")) notices.push({ to: { role: "contractor", id: t.contractorId }, path: "/dashboard/jobs", subject: { k: "mail.cancelled", p }, body: { k: "mail.cancelledText", p } });
    }
  }

  if (before.invoices !== after.invoices) {
    const old = new Map(before.invoices.map((i) => [i.id, i]));
    for (const i of after.invoices) {
      const was = old.get(i.id);
      if (was === i) continue;
      const p = { id: i.id, due: `#date:${i.due}` };
      const path = "/dashboard/invoices";
      const last = i.payments?.at(-1);
      // A refund is known, a chargeback is news.
      if (was && last && last.cents < 0 && last.bankId?.startsWith(ONLINE) && i.payments!.length > (was.payments?.length ?? 0)) notices.push({ to: { role: "manager" }, path: `/dashboard/admin/invoices/view?id=${i.id}`, subject: { k: "mail.moneyBack", p: { ...p, amount: `#eur:${-last.cents}` } }, body: { k: "mail.moneyBackText", p } });
      for (const to of payers(i)) if (!was) notices.push({ to, path, subject: { k: "mail.invoice", p }, body: { k: "mail.invoiceText", p } });
      else if (i.status === "cancelled" && was.status !== "cancelled") notices.push({ to, path, subject: { k: "mail.invoiceOff", p }, body: { k: "mail.invoiceOffText", p } });
      else if (i.lines.length > was.lines.length && i.lines.some((l) => typeof l.label !== "string" && l.label.k === "line.late") && !was.lines.some((l) => typeof l.label !== "string" && l.label.k === "line.late")) notices.push({ to, path, subject: { k: "mail.fee", p }, body: { k: "mail.feeText", p } });
      else if (i.remindedAt.length > was.remindedAt.length) notices.push({ to, path, subject: { k: "mail.reminder", p }, body: { k: "mail.reminderText", p } });
      else if (i.lines.length > was.lines.length && i.lines.slice(was.lines.length).some(isFit)) notices.push({ to, path, subject: { k: "mail.invoiceFit", p }, body: { k: "mail.invoiceFitText", p } });
    }
  }

  if (before.leases !== after.leases) {
    const old = new Map(before.leases.map((l) => [l.id, l]));
    for (const l of after.leases) {
      const was = old.get(l.id);
      if (!was || was === l) continue;
      const last = l.increases?.at(-1);
      const before = was.increases?.at(-1);
      const path = "/dashboard/invoices";
      for (const to of tenants(rentersOf(l))) if (last && (l.increases!.length > (was.increases?.length ?? 0))) {
        const p = { date: `#date:${last.from}`, rent: `#eur:${last.rentCents}`, old: `#eur:${l.increases!.at(-2)?.rentCents ?? l.rentCents}` };
        notices.push({ to, path, subject: { k: "mail.raise", p }, body: { k: "mail.raiseText", p } });
      } else if (before && (l.increases?.length ?? 0) < was.increases!.length && l.rentCents === was.rentCents) {
        const p = { date: `#date:${before.from}` };
        notices.push({ to, path, subject: { k: "mail.raiseOff", p }, body: { k: "mail.raiseOffText", p } });
      }
    }
  }

  // Papers: shared for the first time, to sign, signed, or ready to read.
  if (before.documents !== after.documents) {
    const old = new Map(before.documents.map((d) => [d.id, d]));
    for (const d of after.documents) {
      const was = old.get(d.id);
      if (was === d) continue;
      const p = { name: d.name };
      const signed = (d.signatures?.length ?? 0) > (was?.signatures?.length ?? 0);
      if (signed) notices.push({ to: { role: "manager" }, path: `/dashboard/admin/documents/view?id=${d.id}`, subject: { k: "mail.signed", p }, body: { k: "mail.signedText", p } });
      else if (d.shared && d.residentId && (!was?.shared || (d.signers && !was.signers))) for (const to of tenants(d.signers ?? [d.residentId])) notices.push({ to, path: `/dashboard/documents/view?id=${d.id}`, subject: { k: d.signers ? "mail.sign" : "mail.document", p }, body: { k: d.signers ? "mail.signText" : "mail.documentText", p } });
    }
  }
  if (before.inspections !== after.inspections) {
    const old = new Map(before.inspections.map((i) => [i.id, i]));
    for (const i of after.inspections) {
      const was = old.get(i.id);
      const p = { address: homeOf(i.homeId) };
      if (i.doneAt && !was?.doneAt) for (const to of tenants(i.renterIds)) notices.push({ to, path: `/dashboard/documents/inspection?id=${i.id}`, subject: { k: "mail.inspection", p }, body: { k: "mail.inspectionText", p } });
      else if (was && i.signatures.length > was.signatures.length) notices.push({ to: { role: "manager" }, path: `/dashboard/admin/inspections/view?id=${i.id}`, subject: { k: "mail.inspected", p }, body: { k: "mail.inspectedText", p } });
    }
  }
  if (after.settlements.length > before.settlements.length) {
    const old = new Set(before.settlements.map((s) => s.id));
    // Who has to pay extra already hears about the invoice.
    for (const s of after.settlements) if (!old.has(s.id) && !s.invoiceId) {
      const lease = after.leases.find((l) => l.id === s.leaseId);
      const p = { year: String(s.year) };
      for (const to of tenants(lease ? rentersOf(lease) : [])) notices.push({ to, path: `/dashboard/documents/service?id=${s.id}`, subject: { k: "mail.service", p }, body: { k: "mail.serviceText", p } });
    }
  }

  if (after.statements.length > before.statements.length) for (const s of after.statements.slice(0, after.statements.length - before.statements.length)) {
    const p = { month: `#month:${s.month}` };
    notices.push({ to: { role: "owner", id: s.ownerId }, path: `/dashboard/owner/statement?id=${s.id}`, subject: { k: "mail.statement", p }, body: { k: "mail.statementText", p } });
  }

  if (before.bills !== after.bills) {
    const old = new Map(before.bills.map((b) => [b.id, b.status]));
    for (const b of after.bills) if (old.get(b.id) === "review" && b.status === "rejected") notices.push({ to: { role: "contractor", id: b.contractorId }, path: "/dashboard/jobs", subject: { k: "mail.billBack", p: { id: b.reference } }, body: { k: "mail.billBackText", p: { id: b.reference } } });
  }

  if (before.requests !== after.requests) {
    const old = new Map(before.requests.map((r) => [r.id, r.answer]));
    for (const r of after.requests) if (r.answer && old.has(r.id) && old.get(r.id) !== r.answer) notices.push({ to: { role: "tenant", id: r.residentId }, path: "/dashboard/contact", subject: { k: "mail.answer" }, body: { k: "mail.answerText" } });
  }

  if (after.requests.length > before.requests.length) notices.push({ to: { role: "manager" }, path: "/dashboard/admin/contact-requests", subject: { k: "mail.contact" }, body: { k: "mail.contactText" } });
  // Nobody to tell when a home is empty.
  return notices.filter((n) => n.to.id !== "");
}
