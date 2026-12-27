import { documentsOf } from "./papers";
import { invoicesOf, rentersOf } from "./rent";
import { NO_RECORDS } from "./records";
import type { Actor, Attachment, Command, Role, State, Ticket } from "./types";

/**
 * Who may do what, and who may see what. The browser demo and the server use
 * the same two functions, so the rules are tested once and hold in both.
 */

const ALLOWED: Record<Command["type"], Role | readonly Role[]> = {
  "ticket.attach": ["tenant", "contractor", "manager"], "ticket.detach": ["tenant", "contractor", "manager"],
  "ticket.start": "tenant", "ticket.say": "tenant", "ticket.submit": "tenant", "ticket.discard": "tenant", "ticket.verify": "tenant",
  "document.sign": "tenant", "inspection.sign": "tenant",
  "document.save": "manager", "document.remove": "manager", "template.save": "manager", "template.remove": "manager",
  "inspection.start": "manager", "inspection.item": "manager", "inspection.save": "manager", "inspection.finish": "manager", "inspection.reopen": "manager", "inspection.remove": "manager",
  "service.settle": "manager", "service.cancel": "manager", "service.refunded": "manager", "invoice.fee": "manager",
  "profile.save": "tenant", "onboarding.complete": "tenant", "request.send": "tenant",
  "ticket.acknowledge": "manager", "ticket.offer": "manager", "ticket.withdraw": "manager", "ticket.urgency": "manager",
  "ticket.reply": "manager", "ticket.handback": "manager", "ticket.close": "manager", "ticket.log": "manager", "ticket.confirm": "manager", "ticket.classify": "manager", "ticket.reopen": "manager",
  "residents.import": "manager", "resident.invite": "manager", "resident.moveOut": "manager", "resident.save": "manager", "resident.remove": "manager", "resident.restore": "manager",
  "home.save": "manager", "home.remove": "manager", "home.rooms": "manager", "home.plan": "manager", "asset.save": "manager", "asset.remove": "manager",
  "contractor.save": "manager", "contractor.archive": "manager",
  "invoice.create": "manager", "lease.save": "manager", "lease.remove": "manager", "invoice.cancel": "manager", "invoice.lower": "manager", "bill.paid": "manager", "bill.reopen": "manager", "credit.use": "manager", "rent.run": "manager", "payments.record": "manager", "payment.online": "manager", "payment.remove": "manager", "rent.increase": "manager", "rent.increase.cancel": "manager", "invoice.remind": "manager", "invoices.remind": "manager", "invoice.paid": "manager", "invoice.resolve": "manager", "bill.decide": "manager",
  "owner.save": "manager", "owner.archive": "manager", "statement.publish": "manager", "task.save": "manager", "task.done": "manager", "task.remove": "manager",
  "entry.save": "manager", "entry.remove": "manager", "request.answer": "manager", "request.resolve": "manager", "settings.save": "manager",
  "slots.save": "contractor", "job.accept": "contractor", "job.decline": "contractor", "job.reschedule": "contractor", "job.cancel": "contractor", "bill.correct": "contractor", "job.complete": "contractor",
};

/** Not every contractor uses the app: a manager can enter what they say on the phone. */
const FOR_CONTRACTOR = new Set<Command["type"]>(["job.accept", "job.decline", "job.reschedule", "job.cancel", "job.complete", "bill.correct"]);
/** Someone who moved out can still settle what is left: sign, pay and ask. */
const AFTER_MOVING = new Set<Command["type"]>(["document.sign", "inspection.sign", "request.send", "profile.save"]);

export function mayRun(state: State, actor: Actor, command: Command): boolean {
  if (!Object.hasOwn(ALLOWED, command.type)) return false;
  if (!([] as Role[]).concat(ALLOWED[command.type]).includes(actor.role)) return actor.role === "manager" && FOR_CONTRACTOR.has(command.type);
  if (actor.role === "manager") return true;
  if (actor.role === "owner") return false; // owners look, they change nothing

  if (actor.role === "tenant") {
    const me = state.residents.find((r) => r.id === actor.id);
    if (!me) return false;
    if (command.type === "onboarding.complete") return me.status === "invited";
    if (me.status !== "active" && !(me.status === "moved_out" && AFTER_MOVING.has(command.type))) return false;
    if (command.type === "ticket.start" && command.invoiceId)
      return invoicesOf(state, actor.id).some((i) => i.id === command.invoiceId);
    if (command.type === "document.sign") return documentsOf(state, actor.id).some((d) => d.id === command.documentId);
    if (command.type === "inspection.sign") return state.inspections.some((i) => i.id === command.inspectionId && i.doneAt && i.renterIds.includes(actor.id));
    if ("ticketId" in command) return state.tickets.some((t) => t.id === command.ticketId && t.residentId === actor.id);
    return true;
  }

  if (command.type === "slots.save") return state.contractors.some((c) => c.id === actor.id);
  if (command.type === "bill.correct") return state.bills.some((b) => b.id === command.billId && b.contractorId === actor.id);
  return "ticketId" in command && state.tickets.some((t) => t.id === command.ticketId && t.contractorId === actor.id);
}

/** Your own files, and what the office shares with you. One contractor never sees the quote of another. */
export const mayOpen = (a: Attachment, actor: Actor) =>
  actor.role === "manager" || (a.from.role === actor.role ? a.from.id === actor.id : a.seenBy.includes(actor.role as "tenant"));
const filesFor = (t: Ticket, actor: Actor) => t.files?.filter((a) => mayOpen(a, actor));

function ticketForContractor(t: Ticket, actor: Actor): Ticket {
  // The job itself, without the private conversation. Photos of the problem may come along.
  return {
    ...t,
    messages: t.messages.filter((m) => m.photo).map((m) => ({ ...m, text: "" })),
    quickReplies: [], draft: null, why: undefined, declinedBy: [], invoiceId: undefined, estimate: undefined,
    events: t.events.filter((e) => e.by === "contractor"),
    files: filesFor(t, actor),
  };
}

export function viewFor(state: State, actor: Actor): State {
  if (actor.role === "manager") return state;
  const empty: State = { ...state, ...NO_RECORDS, settings: { ...state.settings, backupEmail: undefined } };

  if (actor.role === "tenant") {
    const me = state.residents.find((r) => r.id === actor.id);
    if (!me || me.status === "imported") return empty;
    const gone = me.status === "moved_out";
    const tickets = state.tickets.filter((t) => t.residentId === me.id).map((t) => ({ ...t, declinedBy: [], estimate: undefined, files: filesFor(t, actor) }));
    const names = new Set(tickets.map((t) => t.contractorId));
    const leases = state.leases.filter((l) => rentersOf(l).includes(me.id));
    const housemates = new Set(leases.flatMap(rentersOf));
    const mine = new Set(leases.map((l) => l.id));
    return {
      ...empty,
      homes: state.homes.filter((h) => h.id === me.homeId).map((h) => ({ ...h, ownerId: undefined, ...(gone && { rooms: [], assets: [], planImage: undefined }) })),
      // First the renter, then who else is on the lease: only their names.
      residents: [me, ...state.residents.filter((r) => r.id !== me.id && housemates.has(r.id)).map((r) => ({ ...r, email: "", phone: "", leaseStart: "" }))],
      // Only the name of whoever is coming: no rates, planning or scores.
      contractors: state.contractors
        .filter((c) => names.has(c.id))
        .map((c) => ({ ...c, base: undefined, email: undefined, phone: undefined, hourlyRate: 0, planned: [], freeSlots: [], visits: 0, firstTimeFixes: 0, ratingSum: 0, ratingCount: 0 })),
      tickets,
      leases,
      // The number a bank gave a payment is for the office.
      invoices: invoicesOf(state, me.id).map((i) => (i.payments ? { ...i, undone: undefined, payments: i.payments.map((p) => ({ ...p, bankId: undefined, iban: undefined })) } : i)),
      documents: documentsOf(state, me.id),
      inspections: state.inspections.filter((i) => i.doneAt && i.renterIds.includes(me.id)),
      settlements: state.settlements.filter((s) => mine.has(s.leaseId) && s.year >= Number(me.leaseStart.slice(0, 4))),
      entries: state.entries,
      requests: state.requests.filter((r) => r.residentId === me.id),
    };
  }

  if (actor.role === "owner") {
    const me = state.owners.find((o) => o.id === actor.id && !o.archived);
    if (!me) return empty;
    const homes = state.homes.filter((h) => h.ownerId === me.id);
    const ids = new Set(homes.map((h) => h.id));
    const leases = state.leases.filter((l) => ids.has(l.homeId));
    const mine = new Set(leases.map((l) => l.id));
    const renters = new Set([...leases.flatMap(rentersOf), ...state.residents.filter((r) => ids.has(r.homeId)).map((r) => r.id)]);
    return {
      ...empty,
      owners: [me],
      homes,
      // Who rents and whether they paid. Not how to reach them, what they wrote or what went wrong with an invoice.
      residents: state.residents.filter((r) => renters.has(r.id)).map((r) => ({ ...r, email: "", phone: "" })),
      leases,
      invoices: state.invoices.filter((i) => i.leaseId && mine.has(i.leaseId)).map((i) => ({ ...i, dispute: undefined, cancelled: undefined, undone: undefined, remindedAt: [], payments: i.payments?.map((p) => ({ ...p, reference: "", bankId: undefined, iban: undefined })) })),
      tickets: state.tickets.filter((t) => t.trade && ids.has(t.homeId)).map((t) => ({ ...t, description: "", messages: [], quickReplies: [], draft: null, why: undefined, declinedBy: [], contractorId: undefined, completionNote: undefined, invoiceId: undefined, rating: undefined, events: [], files: undefined })),
      statements: state.statements.filter((s) => s.ownerId === me.id),
    };
  }

  const jobs = state.tickets.filter((t) => t.contractorId === actor.id);
  const homes = new Set(jobs.map((t) => t.homeId));
  // Contact details only while there is a booked visit.
  const booked = new Set(jobs.filter((t) => t.status === "accepted" || t.status === "awaiting_tenant").map((t) => t.residentId));
  return {
    ...empty,
    contractors: state.contractors.filter((c) => c.id === actor.id),
    tickets: jobs.map((t) => ticketForContractor(t, actor)),
    homes: state.homes.filter((h) => homes.has(h.id)).map((h) => ({ ...h, ownerId: undefined })),
    residents: state.residents.filter((r) => booked.has(r.id)).map((r) => ({ ...r, email: "", leaseStart: "" })),
    bills: state.bills.filter((b) => b.contractorId === actor.id),
  };
}

export const FILE_URL = "/api/files/";

/** Files this person may open: the ones attached to something they can see. */
export const fileIds = (view: Pick<State, "documents" | "inspections" | "tickets" | "homes" | "bills">) =>
  new Set([
    ...view.documents.flatMap((d) => (d.file ? [d.file.id] : [])), ...view.inspections.flatMap((i) => i.items.flatMap((x) => x.photos.map((p) => p.id))),
    ...view.tickets.flatMap((t) => (t.files ?? []).map((a) => a.file.id)), ...view.bills.flatMap((b) => (b.file ? [b.file.id] : [])),
    // With a database, these are addresses of stored files.
    ...[...view.tickets.flatMap((t) => t.messages.map((m) => m.photo)), ...view.homes.map((h) => h.planImage)].flatMap((p) => (p?.startsWith(FILE_URL) ? [p.slice(FILE_URL.length)] : [])),
  ]);
