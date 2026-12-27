import { say as print } from "@/i18n/catalog";
import { CommandSchema } from "@/server/command-schema";
import { mayRun } from "@/core/access";
import { draftStatement, statementTotal } from "@/core/owners";
import { fingerprint } from "@/core/papers";
import { balanceOf, openCharges, paidCents } from "@/core/rent";
import { SLOTS } from "@/core/text";
import { addDays } from "@/core/time";
import type { Actor, Command, State } from "@/core/types";

/** For tests only: decides what the robot of random.test.ts presses next. */

/** Small and repeatable: the same number gives the same run. */
export function dice(seed: number) {
  let a = seed;
  const next = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { next, chance: (p: number) => next() < p, pick: <T,>(list: readonly T[]): T => list[Math.floor(next() * list.length)] };
}
type Dice = ReturnType<typeof dice>;

const SAYINGS = ["The tap is leaking", "bathroom", "It is getting worse", "I smell gas", "Er komt water uit het plafond", "How much is my rent?", "This is wrong", "hello", "asdf", "Send someone", "The kitchen socket is broken", "  ", "<b>hi</b> {id} $& #eur:12", "😀".repeat(30)];
const CHOICES = ["reply.solved", "reply.sendSomeone", "reply.toManager", "reply.wrongInvoice", "topic.leak.fine", "topic.leak.bad", "room.kitchen"];

/* eslint-disable @typescript-eslint/no-explicit-any -- walks the schema, whatever its shape */
function make(schema: any, key: string, d: Dice, s: State, today: string): any {
  const def = schema.def;
  const ids = (list: { id: string }[]) => (list.length ? d.pick(list).id : "none");
  switch (def.type) {
    case "optional": return d.chance(0.5) ? undefined : make(def.innerType, key, d, s, today);
    case "nullable": return d.chance(0.5) ? null : make(def.innerType, key, d, s, today);
    case "literal": return def.values[0];
    case "enum": return d.pick(Object.values(def.entries));
    case "boolean": return d.chance(0.5);
    case "object": return Object.fromEntries(Object.entries(schema.shape).map(([k, v]) => [k, make(v, k, d, s, today)]));
    case "array": return Array.from({ length: Math.floor(d.next() * 4) }, () => make(def.element, key, d, s, today));
    case "number":
      if (key === "rating") return d.pick([1, 3, 5, 0, 6, 2.5]);
      if (key === "dueDay") return d.pick([1, 15, 28, 31]);
      if (key === "bp" || key === "feeBp") return d.pick([0, 310, 600, 2500, 9999]);
      if (key === "year") return d.pick([2026, 2027]);
      if (key === "lateFeeDays") return d.pick([1, 14]);
      if (key === "size") return 1000;
      return d.pick([0, 1, 500, 4999, 50_000, 98_500, 112_100, 250_000, -100, 0.5]);
  }
  switch (key) {
    case "ticketId": return ids(s.tickets.slice(0, 12));
    case "homeId": case "homeIds": return ids(s.homes);
    case "residentId": case "coIds": return ids(s.residents);
    case "contractorId": return ids(s.contractors);
    case "invoiceId": case "invoiceIds": case "to": return ids(s.invoices.slice(0, 25));
    case "paymentId": return ids(s.invoices.flatMap((i) => i.payments ?? []));
    case "billId": return ids(s.bills);
    case "leaseId": case "leaseIds": return ids(s.leases);
    case "ownerId": return ids(s.owners);
    case "documentId": return ids(s.documents);
    case "templateId": return ids(s.templates);
    case "inspectionId": return ids(s.inspections);
    case "settlementId": return ids(s.settlements);
    case "taskId": return ids(s.tasks);
    case "entryId": return ids(s.entries);
    case "requestId": return ids(s.requests);
    case "attachmentId": return ids(s.tickets.flatMap((t) => t.files ?? []));
    case "assetId": return ids(s.homes.flatMap((h) => h.assets));
    case "itemId": case "roomId": return d.pick(["kitchen", "bathroom", "living", "general", "nowhere"]);
    case "slotId": case "slots": return d.pick([...SLOTS.map((x) => x.id), "now"]);
    case "id": return d.pick(["none", ids(s.leases), ids(s.residents), ids(s.homes), ids(s.contractors), ids(s.owners), ids(s.tasks), ids(s.documents), "file-1234567"]);
    case "ref": return d.pick(["pay-1", "pay-2", "pay-3"]);
    case "bankId": return d.pick(["bank-1", "bank-2", "bank-3"]);
    case "mime": return "application/pdf";
    case "email": case "backupEmail": return d.pick(["new@example.com", "other@example.com", "noor@example.com", "nope"]);
    case "timeZone": return d.pick(["Europe/Amsterdam", "America/New_York", "Mars/One"]);
    case "iban": return d.pick(["NL91ABNA0417164300", "", "NL00"]);
    case "month": return d.pick([-2, -1, 0, 1, 2]) + 0 === 0 ? today.slice(0, 7) : addDays(`${today.slice(0, 7)}-15`, d.pick([-61, -30, 30, 61])).slice(0, 7);
    case "from": return `${addDays(`${today.slice(0, 7)}-15`, d.pick([30, 61, 92])).slice(0, 7)}-01`;
    case "on": case "due": case "start": case "end": case "since": case "leaseStart": case "expires": case "gasUntil":
      return d.pick([addDays(today, d.pick([-400, -40, -3, 0, 1, 20, 60])), key === "end" ? "" : today, "2027-02-31"]);
    case "image": case "photo": return "data:image/png;base64,iVBORw0KGgo=";
    case "choice": return d.pick(CHOICES);
    case "text": case "message": case "description": return d.pick(SAYINGS);
    case "of": return "";
  }
  return d.pick(["Something", "Other", "", "  spaces  "]);
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export const SHAPES = CommandSchema.options;

/** Mostly the next sensible step, so runs get past the first screen; sometimes anything at all. */
export function next(d: Dice, s: State, today: string): { actor: Actor; command: Command } {
  const manager: Actor = { role: "manager", id: "m1" };
  if (d.chance(0.45) && s.tickets.length) {
    const t = d.pick(s.tickets.slice(0, 8));
    const renter: Actor = { role: "tenant", id: t.residentId };
    const worker: Actor = { role: "contractor", id: t.contractorId ?? "c1" };
    const ticketId = t.id;
    const free = s.contractors.find((c) => c.id === t.contractorId)?.freeSlots ?? [];
    if (t.status === "intake") {
      if (d.chance(0.1)) return { actor: renter, command: { type: "ticket.discard", ticketId } };
      if (t.draft?.ready) return { actor: renter, command: { type: "ticket.submit", ticketId } };
      const q = t.quickReplies.length ? d.pick(t.quickReplies) : undefined;
      return { actor: renter, command: { type: "ticket.say", ticketId, text: q ? print(q, "en") : d.pick(SAYINGS), ...(q && typeof q !== "string" && { choice: q.k }) } };
    }
    if (!t.acknowledged) return { actor: manager, command: { type: "ticket.acknowledge", ticketId } };
    if (t.status === "awaiting_approval") return { actor: manager, command: { type: "ticket.offer", ticketId, contractorId: d.pick(s.contractors).id } };
    if (t.status === "offered") return { actor: worker, command: d.chance(0.85) ? { type: "job.accept", ticketId, slotId: t.urgency === "emergency" ? "now" : d.pick(free.length ? free : ["0-am"]) } : { type: "job.decline", ticketId } };
    if (t.status === "accepted") return { actor: worker, command: d.chance(0.5) ? { type: "job.complete", ticketId, note: "Done", cents: d.pick([0, 9900, 30000]), reference: d.pick(["A-1", "A-2"]) } : { type: "job.reschedule", ticketId, slotId: d.pick(free.length ? free : ["0-am"]) } };
    if (t.status === "awaiting_tenant") return { actor: renter, command: { type: "ticket.verify", ticketId, solved: d.chance(0.7), rating: d.pick([undefined, 4, 5]) } };
  }
  if (d.chance(0.05)) return { actor: { role: "tenant", id: d.pick(s.residents).id }, command: { type: "ticket.start", text: d.pick(SAYINGS) } };
  if (d.chance(0.12)) {
    const month = d.pick([today.slice(0, 7), addDays(`${today.slice(0, 7)}-15`, -30).slice(0, 7)]);
    const owner = d.pick(s.owners);
    if (d.chance(0.5)) return { actor: manager, command: { type: "statement.publish", ownerId: owner.id, month, totalCents: statementTotal({ lines: draftStatement(s, owner.id, month) }) } };
    return { actor: manager, command: { type: "rent.run", month, leaseIds: openCharges(s, month).map((c) => c.lease.id) } };
  }
  const busy = s.inspections.find((i) => !i.doneAt);
  if (busy && d.chance(0.1)) {
    const item = busy.items.find((x) => !x.condition);
    return { actor: manager, command: item ? { type: "inspection.item", inspectionId: busy.id, itemId: item.id, condition: "good", note: "", photos: [] } : { type: "inspection.finish", inspectionId: busy.id } };
  }
  const done = s.inspections.find((i) => i.doneAt && !i.signatures.length);
  if (done && d.chance(0.1)) return { actor: manager, command: { type: "inspection.reopen", inspectionId: done.id } };
  if (d.chance(0.05)) {
    const doc = s.documents.find((x) => x.signers?.length);
    if (doc) return { actor: { role: "tenant", id: d.pick(doc.signers!) }, command: { type: "document.sign", documentId: doc.id, name: "A Name", of: fingerprint(doc) } };
  }
  // Things that only make sense for one record.
  if (d.chance(0.2)) {
    const waiting = s.tickets.find((t) => t.status === "intake"), done = s.tickets.find((t) => t.status === "awaiting_tenant");
    const credit = s.invoices.find((i) => balanceOf(i) < 0), paid = s.invoices.find((i) => i.payments?.length);
    const raised = s.leases.find((l) => l.increases?.length), empty = s.leases.find((l) => !s.invoices.some((i) => i.leaseId === l.id));
    const seen = s.inspections.find((i) => i.doneAt), rated = s.inspections.find((i) => !i.doneAt), pays = s.bills.find((b) => b.status === "review" || b.status === "rejected");
    const invited = s.residents.find((r) => r.status === "invited"), back = s.settlements.find((x) => !x.invoiceId), late = s.invoices.find((i) => i.remindedAt.length && i.status === "open"), file = s.tickets.find((t) => t.files?.length);
    const online = d.pick(s.invoices.slice(0, 5));
    const profile = { phone: "06", lang: "nl", contactBy: "phone" } as const;
    const options: ({ actor: Actor; command: Command } | undefined)[] = [
      waiting && { actor: { role: "tenant", id: waiting.residentId }, command: { type: "ticket.discard", ticketId: waiting.id } },
      credit && { actor: manager, command: { type: "credit.use", invoiceId: credit.id, to: d.pick([undefined, s.invoices.find((i) => i.residentId === credit.residentId && i.status === "open")?.id]) } },
      paid && { actor: manager, command: { type: "payment.remove", invoiceId: paid.id, paymentId: d.pick(paid.payments!).id } },
      raised && { actor: manager, command: { type: "rent.increase.cancel", leaseId: raised.id, from: raised.increases!.at(-1)!.from } },
      { actor: manager, command: { type: "rent.increase", from: `${addDays(`${today.slice(0, 7)}-15`, 61).slice(0, 7)}-01`, bp: 250, leaseIds: [d.pick(s.leases)?.id ?? "none"] } },
      empty && { actor: manager, command: { type: "lease.remove", leaseId: empty.id } },
      seen && { actor: { role: "tenant", id: seen.renterIds[0] ?? "r1" }, command: { type: "inspection.sign", inspectionId: seen.id, name: "A Name", remark: "" } },
      rated && { actor: manager, command: { type: "inspection.save", inspectionId: rated.id, on: today, meters: {}, keys: "2", note: "" } },
      { actor: manager, command: { type: "document.save", document: { name: "Letter", kind: "letter", residentId: d.pick(s.residents).id, shared: true, body: "Dear renter", sign: d.chance(0.5) } } },
      done && { actor: manager, command: { type: "ticket.confirm", ticketId: done.id, solved: d.chance(0.5) } },
      pays && { actor: { role: "contractor", id: pays.contractorId }, command: { type: "bill.correct", billId: pays.id, cents: 9900, reference: "A-3" } },
      { actor: manager, command: { type: "lease.save", lease: { residentId: d.pick(s.residents).id, start: today, end: "", rentCents: 90_000, serviceCents: 5000, depositCents: 0, dueDay: 1 } } },
      invited && { actor: { role: "tenant", id: invited.id }, command: { type: "onboarding.complete", ...profile } },
      { actor: manager, command: { type: "service.settle", year: Number(today.slice(0, 4)) - 1, costs: [{ label: "Cleaning", cents: d.pick([90_000, 9_000_000]), homeIds: s.homes.slice(0, 5).map((h) => h.id) }], advances: [{ leaseId: d.pick(s.leases)?.id ?? "none", cents: 120_000 }] } },
      ...[0, 1].map(() => online && { actor: manager, command: { type: "payment.online" as const, invoiceId: online.id, ref: `pay-${online.id}`, cents: Math.max(balanceOf(online), paidCents(online)), backCents: d.pick([0, 0, 500, 1_000_000]), on: today, reference: "" } }),
      back && { actor: manager, command: { type: d.chance(0.7) ? "service.refunded" : "service.cancel", settlementId: back.id } },
      late && { actor: manager, command: { type: "invoice.fee", invoiceId: late.id } },
      { actor: manager, command: { type: "invoices.remind", invoiceIds: s.invoices.map((i) => i.id) } },
      file && { actor: manager, command: { type: "ticket.detach", ticketId: file.id, attachmentId: file.files![0].id } },
      { actor: manager, command: { type: "residents.import", rows: [{ name: "New Person", email: `p${s.seq}@example.com`, phone: "", street: "Newstreet", number: String(s.seq), postalCode: "1000 AA", city: "Waterstad", leaseStart: today, rentCents: 90_000 }] } },
      { actor: manager, command: { type: "settings.save", settings: { ...s.settings, timeZone: d.pick(["Europe/Amsterdam", "America/New_York"]) } } },
    ];
    const option = d.pick(options);
    if (option) return option;
  }
  const shape = d.pick(SHAPES);
  const command = make(shape, "", d, s, today) as Command;
  // Usually someone who is allowed to, sometimes anyone.
  const anyone: Actor[] = [manager, { role: "tenant", id: d.pick(s.residents).id }, { role: "contractor", id: d.pick(s.contractors).id }, { role: "owner", id: d.pick(s.owners).id }];
  return { actor: (d.chance(0.8) && anyone.find((a) => mayRun(s, a, command))) || d.pick(anyone), command };
}
