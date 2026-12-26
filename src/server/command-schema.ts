import { z } from "zod";
import type { Command } from "@/core/types";

/** Shapes only. Lengths that matter to people, permissions and status rules are checked in the core. */
const id = z.string().min(1).max(60);
const s = (max = 2000) => z.string().max(max);
const said = { text: s(), choice: s(60).optional(), photo: s(400_000).optional() };
const profile = { phone: s(60), lang: z.enum(["en", "nl", "tr"]), contactBy: z.enum(["email", "phone"]) };
const trade = z.enum(["plumbing", "heating", "electrical", "locks", "general"]);
const docKind = z.enum(["lease", "letter", "certificate", "report", "other"]);
const file = z.object({ id, mime: s(60), size: z.number() });
const on = <T extends string>(type: T) => z.object({ type: z.literal(type), ticketId: id });

export const CommandSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("ticket.start"), invoiceId: id.optional(), ...said }),
  z.object({ type: z.literal("ticket.say"), ticketId: id, ...said }),
  on("ticket.submit"), on("ticket.discard"), on("ticket.acknowledge"), on("ticket.withdraw"), on("ticket.handback"), on("job.decline"),
  on("ticket.verify").extend({ solved: z.boolean(), rating: z.number().optional() }),
  on("ticket.offer").extend({ contractorId: id }),
  on("ticket.urgency").extend({ urgency: z.enum(["emergency", "urgent", "routine"]) }),
  on("ticket.reply").extend({ text: s() }),
  on("ticket.confirm").extend({ solved: z.boolean() }),
  z.object({ type: z.literal("ticket.log"), homeId: id, description: s(), trade, urgency: z.enum(["emergency", "urgent", "routine"]), roomId: id }),
  on("job.reschedule").extend({ slotId: id }),
  on("job.cancel").extend({ reason: s() }),
  z.object({ type: z.literal("bill.correct"), billId: id, cents: z.number(), reference: s(200) }),
  z.object({ type: z.literal("bill.paid"), billId: id }),
  z.object({ type: z.literal("bill.reopen"), billId: id }),
  z.object({ type: z.literal("credit.use"), invoiceId: id, to: id.optional() }),
  on("ticket.classify").extend({ trade, roomId: id }),
  on("ticket.reopen"),
  z.object({ type: z.literal("invoice.cancel"), invoiceId: id, reason: s() }),
  z.object({ type: z.literal("invoice.lower"), invoiceId: id, cents: z.number(), reason: s() }),
  z.object({ type: z.literal("lease.remove"), leaseId: id }),
  z.object({ type: z.literal("request.answer"), requestId: id, answer: s() }),
  z.object({ type: z.literal("document.save"), document: z.object({ id: id.optional(), name: s(300), kind: docKind, homeId: id.optional(), residentId: id.optional(), expires: s(10).optional(), shared: z.boolean(), file: file.optional(), body: s(30_000).optional(), sign: z.boolean() }) }),
  z.object({ type: z.literal("document.remove"), documentId: id }),
  z.object({ type: z.literal("document.sign"), documentId: id, name: s(200), of: s(40) }),
  z.object({ type: z.literal("template.save"), template: z.object({ id: id.optional(), name: s(200), kind: docKind, body: s(30_000), sign: z.boolean() }) }),
  z.object({ type: z.literal("template.remove"), templateId: id }),
  z.object({ type: z.literal("inspection.start"), homeId: id, kind: z.enum(["in", "out", "check"]), on: s(10) }),
  z.object({ type: z.literal("inspection.item"), inspectionId: id, itemId: id, condition: z.enum(["good", "fair", "bad"]).optional(), note: s(), photos: z.array(file).max(10) }),
  z.object({ type: z.literal("inspection.save"), inspectionId: id, on: s(10), meters: z.object({ electricity: s(60).optional(), gas: s(60).optional(), water: s(60).optional() }), keys: s(400), note: s() }),
  z.object({ type: z.literal("inspection.finish"), inspectionId: id }),
  z.object({ type: z.literal("inspection.reopen"), inspectionId: id }),
  z.object({ type: z.literal("inspection.remove"), inspectionId: id }),
  z.object({ type: z.literal("inspection.sign"), inspectionId: id, name: s(200), remark: s() }),
  z.object({ type: z.literal("service.settle"), year: z.number(), costs: z.array(z.object({ label: s(200), cents: z.number(), homeIds: z.array(id).max(5000) })).max(20), advances: z.array(z.object({ leaseId: id, cents: z.number() })).max(5000) }),
  z.object({ type: z.literal("service.cancel"), settlementId: id }),
  z.object({ type: z.literal("service.refunded"), settlementId: id, undo: z.boolean().optional() }),
  z.object({ type: z.literal("invoice.fee"), invoiceId: id }),
  z.object({ type: z.literal("home.remove"), homeId: id }),
  z.object({ type: z.literal("home.rooms"), homeId: id, rooms: z.array(z.object({ id: id.optional(), name: s(100) })).max(20) }),
  z.object({ type: z.literal("resident.save"), resident: z.object({ id: id.optional(), name: s(200), email: s(200), phone: s(60), homeId: id, leaseStart: s(10), lang: profile.lang }) }),
  z.object({ type: z.literal("resident.remove"), residentId: id }),
  z.object({ type: z.literal("resident.restore"), residentId: id }),
  on("ticket.close").extend({ reason: s() }),
  on("job.accept").extend({ slotId: id }),
  on("job.complete").extend({ note: s(), cents: z.number(), reference: s(200) }),
  z.object({ type: z.literal("slots.save"), slots: z.array(id).max(20) }),
  z.object({ type: z.literal("profile.save"), ...profile }),
  z.object({ type: z.literal("onboarding.complete"), ...profile }),
  z.object({ type: z.literal("request.send"), message: s() }),
  z.object({ type: z.literal("residents.import"), rows: z.array(z.object({ name: s(200), email: s(200), phone: s(60), street: s(200), number: s(40), postalCode: s(40), city: s(100), leaseStart: s(40), rentCents: z.number().optional(), serviceCents: z.number().optional(), lang: profile.lang.optional() })).max(500) }),
  z.object({ type: z.literal("resident.invite"), residentId: id }),
  z.object({ type: z.literal("resident.moveOut"), residentId: id, on: s(10).optional() }),
  z.object({ type: z.literal("home.save"), home: z.object({ id: id.optional(), street: s(200), number: s(40), postalCode: s(40), city: s(100) }) }),
  z.object({ type: z.literal("home.plan"), homeId: id, image: s(700_000).nullable() }),
  z.object({ type: z.literal("asset.save"), homeId: id, asset: z.object({ id: id.optional(), name: s(200), detail: s(400), roomId: id }) }),
  z.object({ type: z.literal("asset.remove"), homeId: id, assetId: id }),
  z.object({ type: z.literal("contractor.save"), contractor: z.object({ id: id.optional(), name: s(200), trades: z.array(trade).max(5), gasCertified: z.boolean(), roundTheClock: z.boolean(), hourlyRate: z.number(), email: s(200).optional(), phone: s(60).optional() }) }),
  z.object({ type: z.literal("contractor.archive"), contractorId: id, archived: z.boolean() }),
  z.object({ type: z.literal("invoice.create"), residentId: id, rent: z.boolean().optional(), month: s(7), due: s(10), lines: z.array(z.object({ label: s(200), cents: z.number(), service: z.boolean().optional() })).max(10) }),
  z.object({ type: z.literal("lease.save"), lease: z.object({ id: id.optional(), residentId: id, coIds: z.array(id).max(10).optional(), start: s(10), end: s(10), rentCents: z.number(), serviceCents: z.number(), depositCents: z.number(), dueDay: z.number() }) }),
  z.object({ type: z.literal("rent.run"), month: s(7), leaseIds: z.array(id).max(5000) }),
  z.object({ type: z.literal("payments.record"), rows: z.array(z.object({ invoiceId: id, cents: z.number(), on: s(10), reference: s(200), bankId: s(40).optional(), iban: s(40).optional() })).max(500) }),
  z.object({ type: z.literal("payment.remove"), invoiceId: id, paymentId: id }),
  z.object({ type: z.literal("rent.increase"), from: s(10), bp: z.number(), leaseIds: z.array(id).max(5000) }),
  z.object({ type: z.literal("rent.increase.cancel"), leaseId: id, from: s(10) }),
  z.object({ type: z.literal("invoice.remind"), invoiceId: id }),
  z.object({ type: z.literal("invoices.remind"), invoiceIds: z.array(id).max(5000) }),
  z.object({ type: z.literal("owner.save"), owner: z.object({ id: id.optional(), name: s(200), email: s(200), feeBp: z.number(), since: s(10) }), homeIds: z.array(id).max(5000) }),
  z.object({ type: z.literal("owner.archive"), ownerId: id, archived: z.boolean() }),
  z.object({ type: z.literal("statement.publish"), ownerId: id, month: s(7), totalCents: z.number() }),
  z.object({ type: z.literal("task.save"), task: z.object({ id: id.optional(), title: s(300), due: s(10), homeId: id.optional(), repeat: z.enum(["none", "month", "quarter", "year"]) }) }),
  z.object({ type: z.literal("task.done"), taskId: id }),
  z.object({ type: z.literal("task.remove"), taskId: id }),
  z.object({ type: z.literal("invoice.paid"), invoiceId: id }),
  z.object({ type: z.literal("invoice.resolve"), invoiceId: id, outcome: z.enum(["corrected", "upheld"]), answer: s(), correctionCents: z.number().optional() }),
  z.object({ type: z.literal("bill.decide"), billId: id, approved: z.boolean(), reason: s().optional() }),
  z.object({ type: z.literal("entry.save"), entry: z.object({ id: id.optional(), category: s(200), question: s(400), answer: s(), keywords: z.array(s(100)).max(40) }) }),
  z.object({ type: z.literal("entry.remove"), entryId: id }),
  z.object({ type: z.literal("request.resolve"), requestId: id, resolved: z.boolean() }),
  z.object({ type: z.literal("settings.save"), settings: z.object({ orgName: s(200), email: s(200), phone: s(100), address: s(400), iban: s(60).optional(), timeZone: s(60).optional(), lateFeeCents: z.number().optional(), lateFeeDays: z.number().optional() }) }),
]) satisfies z.ZodType<Command>;

// Fails to compile when a command is added to the core but not here.
type Missing = Exclude<Command["type"], z.infer<typeof CommandSchema>["type"]>;
export const complete: [Missing] extends [never] ? true : Missing = true;
