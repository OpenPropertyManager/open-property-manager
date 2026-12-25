import { slotText } from "./text";
import type { Msg, Role, State } from "./types";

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

  if (before.tickets !== after.tickets) {
    const old = new Map(before.tickets.map((t) => [t.id, t]));
    for (const t of after.tickets) {
      const was = old.get(t.id);
      if (was === t) continue;
      const p = { id: t.id, title: t.title, address: homeOf(t.homeId) };
      const renter = { role: "tenant" as const, id: t.residentId };
      const admin = { to: { role: "manager" as const }, path: `/dashboard/admin/tickets/view?id=${t.id}` };
      const chat = `/dashboard/chat?ticket=${t.id}`;
      if (t.status !== was?.status) {
        if (t.status === "awaiting_approval" && !t.acknowledged) notices.push({ ...admin, alarm: t.id, subject: { k: "mail.emergency", p }, body: { k: "mail.emergencyText", p } });
        else if (t.status === "awaiting_approval" && was?.status === "offered" && t.declinedBy.length > was.declinedBy.length) notices.push({ ...admin, subject: { k: "mail.declined", p }, body: { k: "mail.declinedText", p } });
        else if (t.status === "awaiting_approval" && was?.status === "awaiting_tenant") notices.push({ ...admin, subject: { k: "mail.reopened", p }, body: { k: "mail.reopenedText", p } });
        else if (t.status === "awaiting_approval" && was?.status !== "offered") notices.push({ ...admin, subject: { k: t.trade ? "mail.newRepair" : "mail.newQuestion", p }, body: { k: "mail.newText", p } });
        else if (t.status === "offered") notices.push({ to: { role: "contractor", id: t.contractorId }, path: "/dashboard/jobs", subject: { k: "mail.offer", p }, body: { k: "mail.offerText", p } });
        else if (t.status === "accepted") {
          const when = { ...p, when: slotText(t.slotId, t.visitOn), name: after.contractors.find((c) => c.id === t.contractorId)?.name ?? "" };
          notices.push({ to: renter, path: chat, subject: { k: "mail.booked", p: when }, body: { k: "mail.bookedText", p: when } });
        } else if (t.status === "awaiting_tenant") notices.push({ to: renter, path: chat, subject: { k: "mail.check", p }, body: { k: "mail.checkText", p } });
      }
      const fresh = t.messages.slice(was?.messages.length ?? 0);
      // Closing by a manager and answers to invoice questions arrive as an update in the chat.
      const closedByOffice = t.status === "closed" && was && was.status !== "closed" && t.events.at(-1)?.by === "manager";
      if (closedByOffice || fresh.some((m) => m.from === "manager")) notices.push({ to: renter, path: chat, subject: { k: "mail.message", p }, body: { k: "mail.messageText", p } });
      // Whoever was coming should not stand at the door.
      if (closedByOffice && t.contractorId && (was.status === "accepted" || was.status === "offered")) notices.push({ to: { role: "contractor", id: t.contractorId }, path: "/dashboard/jobs", subject: { k: "mail.cancelled", p }, body: { k: "mail.cancelledText", p } });
    }
  }

  if (before.invoices !== after.invoices) {
    const old = new Map(before.invoices.map((i) => [i.id, i]));
    for (const i of after.invoices) {
      const was = old.get(i.id);
      if (was === i) continue;
      const to = { role: "tenant" as const, id: i.residentId };
      const p = { id: i.id, due: `#date:${i.due}` };
      const path = "/dashboard/invoices";
      if (!was) notices.push({ to, path, subject: { k: "mail.invoice", p }, body: { k: "mail.invoiceText", p } });
      else if (i.remindedAt.length > was.remindedAt.length) notices.push({ to, path, subject: { k: "mail.reminder", p }, body: { k: "mail.reminderText", p } });
    }
  }

  if (after.requests.length > before.requests.length) notices.push({ to: { role: "manager" }, path: "/dashboard/admin/contact-requests", subject: { k: "mail.contact" }, body: { k: "mail.contactText" } });
  return notices;
}
