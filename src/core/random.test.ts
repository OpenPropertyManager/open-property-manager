import { describe, expect, it } from "vitest";
import { attention } from "@/client/attention";
import { isKey, LANGS, say as print } from "@/i18n/catalog";
import { CommandSchema } from "@/server/command-schema";
import { fileIds, mayRun, viewFor } from "./access";
import { figures, related, stalled } from "./followup";
import { WorkflowError } from "./kit";
import { ledger } from "./ledger";
import { noticesFor } from "./notices";
import { overview, rentByMonth } from "./overview";
import { draftStatement, statementsDue, statementTotal } from "./owners";
import { fingerprint } from "./papers";
import { balanceOf, openCharges, paidCents, rentersOf } from "./rent";
import { initialState } from "./seed";
import { invoiceTotal, SLOTS } from "./text";
import { addDays, dayOf } from "./time";
import type { Actor, Command, State } from "./types";
import { apply } from "./workflow";

/**
 * A robot that presses random buttons as all four roles. It knows every command,
 * because it reads the same list the server checks. After each step some things
 * must hold, whatever happened before. A failing run prints its number: that
 * number gives the same run again.
 */

const RUNS = Number(process.env.RANDOM_RUNS ?? 40);
const STEPS = 300;
const START = "2027-01-13T10:00:00.000Z";

/** Small and repeatable: the same number gives the same run. */
function dice(seed: number) {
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

const SHAPES = CommandSchema.options;

/** Mostly the next sensible step, so runs get past the first screen; sometimes anything at all. */
function next(d: Dice, s: State, today: string): { actor: Actor; command: Command } {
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

const unique = (what: string, list: { id: string }[]) => expect(new Set(list.map((x) => x.id)).size, `${what} have different numbers`).toBe(list.length);

function check(s: State, now: string) {
  const today = dayOf(now, s.settings.timeZone);
  for (const k of ["homes", "residents", "contractors", "tickets", "leases", "invoices", "bills", "entries", "requests", "owners", "statements", "tasks", "documents", "templates", "inspections", "settlements"] as const) unique(k, s[k]);
  const homes = new Set(s.homes.map((h) => h.id)), people = new Set(s.residents.map((r) => r.id)), workers = new Map(s.contractors.map((c) => [c.id, c]));

  // Repairs
  const taken = new Set<string>();
  for (const t of s.tickets) {
    expect(homes.has(t.homeId), `${t.id} has a home`).toBe(true);
    expect(!t.residentId || people.has(t.residentId), `${t.id} has a renter`).toBe(true);
    const busy = ["offered", "accepted", "awaiting_tenant"].includes(t.status);
    if (busy) expect(workers.has(t.contractorId!), `${t.id} is ${t.status} by someone`).toBe(true);
    if (t.status === "awaiting_approval" || t.status === "intake") expect([t.contractorId, t.slotId, t.visitOn], `${t.id} waits, so nobody is coming`).toEqual([undefined, undefined, undefined]);
    if (t.status === "accepted") {
      expect(t.visitOn, `${t.id} has a day`).toMatch(/^\d{4}-\d\d-\d\d$/);
      if (t.slotId !== "now") {
        const slot = `${t.contractorId} ${t.slotId}`;
        expect(taken.has(slot), `${slot} is booked once`).toBe(false);
        taken.add(slot);
        expect(workers.get(t.contractorId!)!.freeSlots, `${slot} is no longer free`).not.toContain(t.slotId);
      }
    }
    if (t.status !== "intake") expect(t.draft, `${t.id} was sent`).toBeNull();
    expect(new Set(t.messages.map((m) => m.id)).size, `${t.id} messages have different numbers`).toBe(t.messages.length);
  }
  for (const c of s.contractors) {
    expect(new Set(c.freeSlots).size, `${c.id} free times are listed once`).toBe(c.freeSlots.length);
    expect(c.firstTimeFixes).toBeLessThanOrEqual(c.visits);
  }

  // Money
  for (const i of s.invoices) {
    for (const n of [invoiceTotal(i), balanceOf(i)]) expect(Number.isSafeInteger(n), `${i.id} is in whole cents`).toBe(true);
    expect(invoiceTotal(i), `${i.id} is never below zero`).toBeGreaterThanOrEqual(0);
    if (i.status === "open") expect(balanceOf(i), `${i.id} is open, so there is something to pay`).toBeGreaterThan(0);
    if (i.status === "paid") expect(balanceOf(i), `${i.id} is paid, so nothing is left`).toBeLessThanOrEqual(0);
  }
  // Money that was moved from one invoice to another cancels out.
  const moved = s.invoices.flatMap((i) => (i.payments ?? []).filter((p) => p.moved));
  expect(moved.reduce((sum, p) => sum + p.cents, 0), "moved money cancels out").toBe(0);
  // One rent per lease per month.
  const months = s.invoices.filter((i) => i.leaseId && !i.kind && i.status !== "cancelled").map((i) => `${i.leaseId} ${i.month}`);
  expect(new Set(months).size, "a month is charged once").toBe(months.length);
  for (const l of s.leases) {
    expect(homes.has(l.homeId) && rentersOf(l).every((id) => people.has(id)), `${l.id} has a home and renters`).toBe(true);
    expect(new Set(rentersOf(l)).size).toBe(rentersOf(l).length);
  }
  // An owner never gets the same money twice.
  for (const o of s.owners) {
    const lines = s.statements.filter((x) => x.ownerId === o.id).flatMap((x) => x.lines).filter((l) => l.kind === "cost").map((l) => l.ref);
    expect(new Set(lines).size, `${o.id} pays a repair once`).toBe(lines.length);
  }

  // Everything the screens calculate
  overview(s, today, now); rentByMonth(s, today); figures(s, now); statementsDue(s, today); ledger(s, "2026-01-01", "2028-01-01");
  for (const t of s.tickets) { stalled(t, now, s.settings.timeZone); related(s, t, now); }
}

/** What each role can see, in one piece of text, must not hold anything that belongs to someone else. */
function checkViews(s: State, today: string) {
  const actors: Actor[] = [...s.residents.map((r) => ({ role: "tenant" as const, id: r.id })), ...s.contractors.map((c) => ({ role: "contractor" as const, id: c.id })), ...s.owners.map((o) => ({ role: "owner" as const, id: o.id }))];
  for (const actor of actors) {
    const v = viewFor(s, actor), text = JSON.stringify(v), who = `${actor.role} ${actor.id}`;
    attention(v, actor, today); fileIds(v);
    for (const r of v.residents) if (r.id !== actor.id) expect(r.email, `${who} does not see the email of ${r.id}`).toBe("");
    if (s.settings.backupEmail) expect(v.settings.backupEmail, who).toBeUndefined();
    expect(text, who).not.toMatch(/"bankId":|"undone":\[/);
    if (actor.role !== "owner") expect(v.owners.length + v.statements.length + v.tasks.length, `${who} sees nothing of owners`).toBe(0);
    if (actor.role !== "contractor") expect(v.bills.length, `${who} sees no bills`).toBe(0);
    if (actor.role === "contractor") expect(v.invoices.length + v.leases.length + v.documents.length, `${who} sees no rent`).toBe(0);
    for (const t of v.tickets) if (actor.role === "tenant") expect(t.residentId, who).toBe(actor.id); else if (actor.role === "contractor") expect(t.contractorId, who).toBe(actor.id);
  }
}

/** Every text in the data can be printed in every language, with all its blanks filled in. */
function checkTexts(value: unknown, path = ""): void {
  if (Array.isArray(value)) return value.forEach((x, i) => checkTexts(x, `${path}[${i}]`));
  if (!value || typeof value !== "object") return;
  const k = (value as { k?: unknown }).k;
  if (typeof k === "string" && !path.endsWith(".p")) {
    if (/^tpl\..*\.body$/.test(k)) return; // filled in from the lease later
    if (!isKey(k)) throw new Error(`No text for ${k} (${path})`);
    const filled = Object.fromEntries(Object.keys((value as { p?: object }).p ?? {}).map((x) => [x, "x"]));
    for (const { id } of LANGS) expect(print({ k, p: filled }, id), `${k} has all its blanks filled in (${path})`).toMatch(/^[^{}]+$/);
    return;
  }
  for (const [key, x] of Object.entries(value)) checkTexts(x, `${path}.${key}`);
}

function freeze<T>(x: T): T {
  if (x && typeof x === "object" && !Object.isFrozen(x)) { Object.freeze(x); Object.values(x).forEach(freeze); }
  return x;
}

describe("whatever people press, in whatever order", () => {
  const reached = new Map<string, number>();
  for (let run = 1; run <= RUNS; run++)
    it(`run ${run}`, () => {
      const d = dice(run);
      let clock = Date.parse(START);
      let s = freeze(initialState(new Date(clock)));
      const log: string[] = [];
      try {
        for (let step = 0; step < STEPS; step++) {
          if (d.chance(0.2)) clock += Math.floor(d.next() * 4 * 864e5);
          const now = new Date(clock).toISOString();
          const today = dayOf(now, s.settings.timeZone);
          const { actor, command } = next(d, s, today);
          log.push(`${actor.role} ${actor.id} ${JSON.stringify(command)}`);
          let after: State;
          try { after = apply(s, command, { actor, now }); } catch (e) { if (e instanceof WorkflowError) { log.pop(); continue; } throw e; }
          reached.set(command.type, (reached.get(command.type) ?? 0) + 1);
          if (after === s) continue;
          for (const n of noticesFor(s, after)) checkTexts([n.subject, n.body]);
          s = freeze(after);
          check(s, now);
          if (step % 25 === 0) { checkViews(s, today); checkTexts(s); }
        }
      } catch (e) {
        throw new Error(`Run ${run} failed after:\n${log.slice(-6).join("\n")}\n\n${(e as Error).message}`, { cause: e });
      }
    });

  it("reached every command", () => {
    if (RUNS < 40) return;
    expect(SHAPES.map((o) => (o.shape.type as unknown as { def: { values: string[] } }).def.values[0]).filter((x) => !reached.has(x))).toEqual([]);
  });
});
