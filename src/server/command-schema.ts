import { z } from "zod";
import type { Command } from "@/core/types";

/** Shapes only. Lengths that matter to people, permissions and status rules are checked in the core. */
const id = z.string().min(1).max(60);
const s = (max = 2000) => z.string().max(max);
const said = { text: s(), choice: s(60).optional(), photo: s(400_000).optional() };
const profile = { phone: s(60), lang: z.enum(["en", "nl", "tr"]), contactBy: z.enum(["email", "phone"]) };
const trade = z.enum(["plumbing", "heating", "electrical", "locks", "general"]);
const on = <T extends string>(type: T) => z.object({ type: z.literal(type), ticketId: id });

export const CommandSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("ticket.start"), invoiceId: id.optional(), ...said }),
  z.object({ type: z.literal("ticket.say"), ticketId: id, ...said }),
  on("ticket.submit"), on("ticket.discard"), on("ticket.acknowledge"), on("ticket.withdraw"), on("ticket.handback"), on("job.decline"),
  on("ticket.verify").extend({ solved: z.boolean(), rating: z.number().optional() }),
  on("ticket.offer").extend({ contractorId: id }),
  on("ticket.urgency").extend({ urgency: z.enum(["emergency", "urgent", "routine"]) }),
  on("ticket.reply").extend({ text: s() }),
  on("ticket.close").extend({ reason: s() }),
  on("job.accept").extend({ slotId: id }),
  on("job.complete").extend({ note: s(), cents: z.number(), reference: s(200) }),
  z.object({ type: z.literal("slots.save"), slots: z.array(id).max(20) }),
  z.object({ type: z.literal("profile.save"), ...profile }),
  z.object({ type: z.literal("onboarding.complete"), ...profile }),
  z.object({ type: z.literal("request.send"), message: s() }),
  z.object({ type: z.literal("residents.import"), rows: z.array(z.object({ name: s(200), email: s(200), phone: s(60), street: s(200), number: s(40), postalCode: s(40), city: s(100), leaseStart: s(40), rentCents: z.number().optional(), serviceCents: z.number().optional() })).max(500) }),
  z.object({ type: z.literal("resident.invite"), residentId: id }),
  z.object({ type: z.literal("resident.moveOut"), residentId: id }),
  z.object({ type: z.literal("home.save"), home: z.object({ id, street: s(200), number: s(40), postalCode: s(40), city: s(100) }) }),
  z.object({ type: z.literal("home.plan"), homeId: id, image: s(700_000).nullable() }),
  z.object({ type: z.literal("asset.save"), homeId: id, asset: z.object({ id: id.optional(), name: s(200), detail: s(400), roomId: id }) }),
  z.object({ type: z.literal("asset.remove"), homeId: id, assetId: id }),
  z.object({ type: z.literal("contractor.save"), contractor: z.object({ id: id.optional(), name: s(200), trades: z.array(trade).max(5), gasCertified: z.boolean(), roundTheClock: z.boolean(), hourlyRate: z.number() }) }),
  z.object({ type: z.literal("contractor.archive"), contractorId: id, archived: z.boolean() }),
  z.object({ type: z.literal("invoice.create"), residentId: id, month: s(7), due: s(10), lines: z.array(z.object({ label: s(200), cents: z.number() })).max(10) }),
  z.object({ type: z.literal("lease.save"), lease: z.object({ id: id.optional(), residentId: id, start: s(10), end: s(10), rentCents: z.number(), serviceCents: z.number(), depositCents: z.number(), dueDay: z.number() }) }),
  z.object({ type: z.literal("rent.run"), month: s(7), leaseIds: z.array(id).max(5000) }),
  z.object({ type: z.literal("payments.record"), rows: z.array(z.object({ invoiceId: id, cents: z.number(), on: s(10), reference: s(200), bankId: s(40).optional() })).max(500) }),
  z.object({ type: z.literal("payment.remove"), invoiceId: id, paymentId: id }),
  z.object({ type: z.literal("invoice.remind"), invoiceId: id }),
  z.object({ type: z.literal("invoice.paid"), invoiceId: id }),
  z.object({ type: z.literal("invoice.resolve"), invoiceId: id, outcome: z.enum(["corrected", "upheld"]), answer: s(), correctionCents: z.number().optional() }),
  z.object({ type: z.literal("bill.decide"), billId: id, approved: z.boolean() }),
  z.object({ type: z.literal("entry.save"), entry: z.object({ id: id.optional(), category: s(200), question: s(400), answer: s(), keywords: z.array(s(100)).max(40) }) }),
  z.object({ type: z.literal("entry.remove"), entryId: id }),
  z.object({ type: z.literal("request.resolve"), requestId: id, resolved: z.boolean() }),
  z.object({ type: z.literal("settings.save"), settings: z.object({ orgName: s(200), email: s(200), phone: s(100), address: s(400) }) }),
]) satisfies z.ZodType<Command>;

// Fails to compile when a command is added to the core but not here.
type Missing = Exclude<Command["type"], z.infer<typeof CommandSchema>["type"]>;
export const complete: [Missing] extends [never] ? true : Missing = true;
