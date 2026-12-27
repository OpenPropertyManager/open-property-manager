import { describe, expect, it } from "vitest";
import { mayRun, viewFor } from "./access";
import { rankContractors } from "./dispatch";
import { noticesFor } from "./notices";
import { nextDue, overview } from "./overview";
import { draftStatement, statementTotal } from "./owners";
import { fingerprint, settlementDrafts } from "./papers";
import { balanceOf, invoicesOf, lateFeeFor, matchPayments, openCharges, readBankFile, type BankLine } from "./rent";
import { initialState } from "./seed";
import { invoiceTotal, unanswered } from "./text";
import type { Actor, Command, Lease, State } from "./types";
import { apply } from "./workflow";

/** What happens when something changes afterwards, or when someone repeats what they said. */

const NOW = "2027-01-13T10:00:00.000Z"; // a Wednesday
const manager: Actor = { role: "manager", id: "m1" };
const noor: Actor = { role: "tenant", id: "r1" };
const marcus: Actor = { role: "tenant", id: "r4" };
const plumber: Actor = { role: "contractor", id: "c1" };
const start = () => initialState(new Date(NOW));
const go = (s: State, actor: Actor, ...commands: Command[]) => commands.reduce((x, c) => apply(x, c, { actor, now: NOW }), s);
const ticket = (s: State, id = "T-105") => s.tickets.find((t) => t.id === id)!;
const told = (a: State, b: State) => noticesFor(a, b).map((n) => `${n.to.id ?? n.to.role}:${n.subject.k}`);
const say = (text: string, ticketId = "T-105"): Command => ({ type: "ticket.say", ticketId, text });

describe("danger", () => {
  const gas = () => go(start(), noor, { type: "ticket.start", text: "I smell gas" });
  const taken = () => go(gas(), manager, { type: "ticket.acknowledge", ticketId: "T-105" });

  it("wakes the manager again when the same danger is reported again", () => {
    const before = taken();
    const after = go(before, noor, say("The gas smell is back"));
    expect(after.tickets).toHaveLength(before.tickets.length);
    expect(ticket(after).acknowledged).toBe(false);
    expect(noticesFor(before, after)).toMatchObject([{ alarm: "T-105", subject: { k: "mail.emergency" } }]);
    expect(told(after, go(after, noor, say("I still smell gas")))).toEqual([]); // that alarm is still ringing
  });

  it("does so while a contractor is on the way, and after the visit seemed done", () => {
    const coming = go(go(taken(), manager, { type: "ticket.offer", ticketId: "T-105", contractorId: "c2" }), { role: "contractor", id: "c2" }, { type: "job.accept", ticketId: "T-105", slotId: "now" });
    const again = go(coming, noor, say("The gas smell is getting stronger, gas leak"));
    expect(ticket(again)).toMatchObject({ status: "accepted", acknowledged: false });
    expect(overview(again, "2027-01-13").emergencies).toBe(1);
    expect(ticket(go(again, manager, { type: "ticket.acknowledge", ticketId: "T-105" }))).toMatchObject({ status: "accepted", acknowledged: true });
    const done = go(coming, { role: "contractor", id: "c2" }, { type: "job.complete", ticketId: "T-105", note: "Fixed", cents: 1, reference: "x" });
    const back = go(done, noor, say("I smell gas again"));
    expect(ticket(back)).toMatchObject({ status: "awaiting_approval", acknowledged: false, reopened: 1, contractorId: undefined });
    expect(told(done, back)).toEqual(["manager:mail.emergency"]);
  });

  it("does not wait in the contact form", () => {
    const s = go(start(), noor, { type: "request.send", message: "Hello, I smell gas in the hallway" });
    expect(s.requests).toHaveLength(start().requests.length);
    expect(ticket(s)).toMatchObject({ urgency: "emergency", acknowledged: false });
    expect(ticket(s).messages.at(-1)?.tone).toBe("danger");
  });
});

describe("conversation", () => {
  const leak = () => go(start(), noor, { type: "ticket.start", text: "Water is dripping under my kitchen sink" }, { type: "ticket.say", ticketId: "T-105", text: "About the same", choice: "topic.leak.fine" }, { type: "ticket.submit", ticketId: "T-105" });

  it("tells the managers once that a renter wrote back, until someone answers", () => {
    const mine = go(leak(), manager, { type: "ticket.reply", ticketId: "T-105", text: "Which tap?" });
    const one = go(mine, noor, say("The left one"));
    expect(unanswered(ticket(one))).toBe(true);
    expect(told(mine, one)).toEqual(["manager:mail.renterWrote"]);
    const two = go(one, noor, say("Hello?"));
    expect(told(one, two)).toEqual([]);
    const answered = go(two, manager, { type: "ticket.reply", ticketId: "T-105", text: "Thanks" });
    expect(unanswered(ticket(answered))).toBe(false);
    expect(told(answered, go(answered, noor, say("Ok")))).toEqual(["manager:mail.renterWrote"]);
  });

  it("lets a manager turn a question into a repair, and open a closed one again", () => {
    let s = go(start(), noor, { type: "ticket.start", text: "Is the thing on the wall supposed to do that?" }, { type: "ticket.say", ticketId: "T-105", text: "Ask my manager", choice: "reply.toManager" });
    expect(ticket(s).trade).toBeUndefined();
    s = go(s, manager, { type: "ticket.classify", ticketId: "T-105", trade: "heating", roomId: "living" });
    expect(ticket(s)).toMatchObject({ trade: "heating", needsGasCertificate: true, roomId: "living", title: { k: "trade.heating" } });
    expect(rankContractors(ticket(s), undefined, s.contractors, NOW).candidates.length).toBeGreaterThan(0);
    s = go(s, manager, { type: "ticket.close", ticketId: "T-105", reason: "Done" }, { type: "ticket.reopen", ticketId: "T-105" });
    expect(ticket(s)).toMatchObject({ status: "awaiting_approval", reopened: 1 });
    expect(() => go(s, manager, { type: "ticket.reopen", ticketId: "T-105" })).toThrow("error.status");
  });

  it("lets a manager do what a contractor says on the phone", () => {
    let s = go(leak(), manager, { type: "ticket.offer", ticketId: "T-105", contractorId: "c1" });
    const offered = s;
    s = go(s, manager, { type: "job.accept", ticketId: "T-105", slotId: "1-pm" });
    expect(told(offered, s)).toEqual(["r1:mail.booked"]);
    expect(ticket(s).events.at(-1)?.by).toBe("manager");
    expect(s.contractors.find((c) => c.id === "c1")?.freeSlots).not.toContain("1-pm");
    s = go(s, manager, { type: "job.complete", ticketId: "T-105", note: "New seal", cents: 9000, reference: "A-1" });
    expect(s.bills[0]).toMatchObject({ contractorId: "c1", cents: 9000 });
    expect(mayRun(s, { role: "contractor", id: "c3" }, { type: "bill.correct", billId: s.bills[0].id, cents: 1, reference: "x" })).toBe(false);
  });

  it("makes no bill for work that costs nothing", () => {
    const s = go(go(go(leak(), manager, { type: "ticket.offer", ticketId: "T-105", contractorId: "c1" }), plumber, { type: "job.accept", ticketId: "T-105", slotId: "1-pm" }), plumber, { type: "job.complete", ticketId: "T-105", note: "Under warranty", cents: 0, reference: "" });
    expect(s.bills).toHaveLength(start().bills.length);
    expect(ticket(s).status).toBe("awaiting_tenant");
  });

  it("prefers who can come first from today, not first in the week", () => {
    const s = start();
    const [a, b] = ["c1", "c4"].map((id) => ({ ...s.contractors.find((c) => c.id === id)!, base: undefined, planned: [], trades: ["plumbing" as const] }));
    const job = { trade: "plumbing" as const, urgency: "routine" as const, needsGasCertificate: false, declinedBy: [] };
    // On a Wednesday, Friday is two days away and Monday five.
    const { candidates } = rankContractors(job, undefined, [{ ...a, freeSlots: ["0-am"] }, { ...b, freeSlots: ["4-am"] }], NOW);
    const part = (id: string) => candidates.find((c) => c.contractor.id === id)!.parts.availability;
    expect(part("c4")).toBeGreaterThan(part("c1"));
  });
});

const lease = (patch: Partial<Lease> = {}): Lease => ({ id: "L-x", residentId: "r6", homeId: "h6", start: "2026-01-01", end: "", rentCents: 93000, serviceCents: 3100, depositCents: 0, dueDay: 1, ...patch });
const only = (...leases: Lease[]): State => ({ ...start(), invoices: [], leases });
const change = (l: Lease, patch: Partial<Lease>): Command => ({ type: "lease.save", lease: { ...l, ...patch } });

describe("lease dates after the rent run", () => {
  const charged = () => go(only(lease()), manager, { type: "rent.run", month: "2027-01", leaseIds: ["L-x"] }, { type: "rent.run", month: "2027-02", leaseIds: ["L-x"] });
  const of = (s: State, month: string) => s.invoices.find((i) => i.month === month)!;

  it("charges only the days that are left, and cancels the months after", () => {
    const before = charged();
    const s = go(before, manager, change(lease(), { end: "2027-01-10" }));
    expect(invoiceTotal(of(s, "2027-01"))).toBe(30000 + 1000);
    expect(of(s, "2027-01").lines.slice(2)).toMatchObject([{ label: { k: "line.fit", p: { days: 10, of: 31 } } }, { service: true, cents: -2100 }]);
    expect(of(s, "2027-02")).toMatchObject({ status: "cancelled" });
    expect(told(before, s).sort()).toEqual(["r6:mail.invoiceFit", "r6:mail.invoiceOff"]);
    // Longer again: the cancelled month can be charged again, the other one goes back up.
    const back = go(s, manager, change(lease({ end: "2027-01-10" }), { end: "" }));
    expect(invoiceTotal(of(back, "2027-01"))).toBe(96100);
    expect(openCharges(back, "2027-02")).toHaveLength(1);
  });

  it("shows money back when it was paid already, and asks again when the lease gets longer", () => {
    const paid = go(charged(), manager, { type: "invoice.paid", invoiceId: of(charged(), "2027-01").id });
    const s = go(paid, manager, change(lease(), { end: "2027-01-10" }));
    expect(of(s, "2027-01").status).toBe("paid");
    expect(balanceOf(of(s, "2027-01"))).toBe(-65100);
    const longer = go(paid, manager, change(lease(), { end: "2027-01-10" }), { type: "credit.use", invoiceId: of(paid, "2027-01").id }, change(lease({ end: "2027-01-10" }), { end: "2027-01-20" }));
    expect(of(longer, "2027-01")).toMatchObject({ status: "open", due: "2027-01-27" });
    expect(balanceOf(of(longer, "2027-01"))).toBe(31000);
  });

  it("follows a move-out, and leaves invoices that were typed in alone", () => {
    const typed: Command = { type: "invoice.create", residentId: "r6", month: "2027-01", due: "2027-01-20", lines: [{ label: "Key", cents: 2500 }] };
    const s = go(charged(), manager, typed, { type: "resident.moveOut", residentId: "r6" });
    expect(invoiceTotal(s.invoices.find((i) => i.lines[0].label === "Key")!)).toBe(2500);
    expect(invoiceTotal(s.invoices.find((i) => i.month === "2027-01" && i.leaseId)!)).toBe(39000 + 1300);
  });

  it("does not see the difference as a correction of the advance", () => {
    const s = go(charged(), manager, change(lease(), { end: "2027-01-10" }));
    expect(settlementDrafts(s, 2027, [{ label: "Cleaning", cents: 1000, homeIds: ["h6"] }], "2027-01-13")[0]).toMatchObject({ advanceCents: 1000, corrected: false, estimated: false });
  });

  it("never takes more off than is on the invoice", () => {
    let s = charged();
    s = go(s, manager, { type: "invoice.lower", invoiceId: of(s, "2027-01").id, cents: 90000, reason: "Gift" }, change(lease(), { end: "2027-01-10" }));
    expect(invoiceTotal(of(s, "2027-01"))).toBe(0);
  });

  it("removes a lease made by mistake once its invoices are cancelled", () => {
    let s = charged();
    expect(() => go(s, manager, { type: "lease.remove", leaseId: "L-x" })).toThrow("error.inUse");
    for (const i of s.invoices) s = go(s, manager, { type: "invoice.cancel", invoiceId: i.id, reason: "Mistake" });
    expect(go(s, manager, { type: "lease.remove", leaseId: "L-x" }).leases).toEqual([]);
  });

  it("ends a shared lease when everyone has a last day", () => {
    const one = go(start(), manager, { type: "resident.moveOut", residentId: "r4", on: "2027-02-10" });
    const end = start().leases.find((l) => l.id === "L-4")!.end;
    expect(one.leases.find((l) => l.id === "L-4")!.end).toBe(end);
    const both = go(one, manager, { type: "resident.moveOut", residentId: "r7", on: "2027-02-20" });
    expect(both.leases.find((l) => l.id === "L-4")!.end).toBe("2027-02-20");
  });
});

describe("after moving out", () => {
  const gone = () => go(start(), manager, { type: "resident.moveOut", residentId: "r1" });
  it("keeps a renter's own invoices and papers, and nothing about the home", () => {
    const v = viewFor(gone(), noor);
    expect(v.invoices.map((i) => i.id).sort()).toEqual(["F-1501", "F-1601", "F-1701", "F-1801", "F-1901", "F-2001"]);
    expect(v.homes[0]).toMatchObject({ assets: [], rooms: [], planImage: undefined });
    expect(v.documents.every((d) => d.residentId === "r1" || d.signers?.includes("r1"))).toBe(true);
    expect(v.invoices.flatMap((i) => i.payments ?? []).every((p) => !p.iban && !p.bankId)).toBe(true);
  });
  it("still lets them sign and write, but not report repairs", () => {
    const s = gone();
    const doc = s.documents.find((d) => d.signers?.includes("r1"))!;
    expect(go(s, noor, { type: "document.sign", documentId: doc.id, name: "Noor", of: fingerprint(doc) }).documents.find((d) => d.id === doc.id)?.signatures).toHaveLength(1);
    expect(() => go(s, noor, { type: "document.sign", documentId: doc.id, name: "Noor", of: "older" })).toThrow("error.changed");
    expect(go(s, noor, { type: "request.send", message: "When do I get my deposit? It smells like gas" }).requests[0].residentId).toBe("r1");
    expect(() => go(s, noor, { type: "ticket.start", text: "My tap leaks" })).toThrow("error.forbidden");
  });
});

describe("money that came in", () => {
  const line = (over: Partial<BankLine>): BankLine => ({ bankId: "b", on: "2027-01-12", cents: 1000, name: "N. Visser", text: "", ...over });
  const name = (id: string) => start().residents.find((r) => r.id === id)!.name;

  it("does not book a payment again that someone typed in before", () => {
    const s = go(start(), manager, { type: "payments.record", rows: [{ invoiceId: "F-2001", cents: 114350, on: "2027-01-12", reference: "" }] }, { type: "invoice.create", residentId: "r1", month: "2027-02", due: "2027-02-01", lines: [{ label: "Other", cents: 114350 }] });
    const [first, second] = matchPayments(s, [line({ name: name("r1"), cents: 114350 }), line({ bankId: "c", name: name("r1"), cents: 114350 })]);
    expect(first).toMatchObject({ parts: [], sure: false, why: { k: "match.maybe" } });
    expect(second).toMatchObject({ sure: true }); // a second one is really new
    expect(matchPayments(s, [line({ on: "2027-02-02", name: name("r1"), cents: 114350 })])[0].sure).toBe(true);
    expect(matchPayments(s, [line({ on: "2027-02-02", text: "F-2001", cents: 114350 })])[0].why.k).toBe("match.maybe");
  });

  it("spreads a bigger payment over the oldest invoices, for a person to check", () => {
    const s = go(start(), manager, { type: "invoice.create", residentId: "r1", month: "2027-02", due: "2027-02-01", lines: [{ label: "Other", cents: 50000 }] });
    const owed = balanceOf(s.invoices.find((i) => i.id === "F-2001")!);
    expect(matchPayments(s, [line({ name: name("r1"), cents: owed + 20000 })])[0]).toMatchObject({ sure: false, parts: [{ invoiceId: "F-2001", cents: owed }, { cents: 20000 }] });
    expect(matchPayments(s, [line({ name: name("r1"), cents: owed + 60000 })])[0]).toMatchObject({ why: { k: "match.over" }, parts: [{}, { cents: 60000 }] });
  });

  it("moves what was paid too much to another invoice, and back", () => {
    let s = go(start(), manager, { type: "payments.record", rows: [{ invoiceId: "F-2001", cents: 124350, on: "2027-01-12", reference: "" }] }, { type: "invoice.create", residentId: "r1", month: "2027-02", due: "2027-02-01", lines: [{ label: "Other", cents: 50000 }] });
    const next = s.invoices[0].id;
    const left = (x: State, id: string) => balanceOf(x.invoices.find((i) => i.id === id)!);
    const credit = -left(s, "F-2001");
    expect(credit).toBe(10000);
    s = go(s, manager, { type: "credit.use", invoiceId: "F-2001", to: next });
    expect([left(s, "F-2001"), left(s, next)]).toEqual([0, 40000]);
    const id = s.invoices.find((i) => i.id === next)!.payments![0].id;
    const undone = go(s, manager, { type: "payment.remove", invoiceId: next, paymentId: id });
    expect([left(undone, "F-2001"), left(undone, next)]).toEqual([-10000, 50000]);
    expect(left(go(undone, manager, { type: "credit.use", invoiceId: "F-2001" }), "F-2001")).toBe(0);
    expect(() => go(s, manager, { type: "credit.use", invoiceId: "F-2001" })).toThrow("error.status");
    expect(() => go(undone, manager, { type: "credit.use", invoiceId: "F-2001", to: "F-2003" })).toThrow("error.status"); // someone else's
  });

  it("counts the days for a late fee from a reminder that was sent when it was late", () => {
    const settings = { ...start().settings, lateFeeCents: 4000, lateFeeDays: 14 };
    const i = { ...start().invoices.find((x) => x.id === "F-2003")!, due: "2027-01-09" };
    expect(lateFeeFor(settings, { ...i, remindedAt: ["2026-12-20T10:00:00.000Z"] }, NOW)).toBe(0);
    expect(lateFeeFor(settings, { ...i, remindedAt: ["2026-12-20T10:00:00.000Z", "2027-01-10T10:00:00.000Z"] }, "2027-01-25T10:00:00.000Z")).toBe(4000);
  });

  it("reads the columns banks spread a message over, and says which file to use instead", () => {
    const rabo = '"IBAN/BBAN","Datum","Bedrag","Tegenrekening IBAN/BBAN","Naam tegenpartij","Betalingskenmerk","Omschrijving-1","Omschrijving-2"\n"NL","2027-01-12","+10,00","NL91ABNA0417164300","A. Bee","","huur januari","F-2001"';
    expect(readBankFile(rabo).lines[0]).toMatchObject({ text: "huur januari F-2001", iban: "NL91ABNA0417164300" });
    expect(readBankFile(":20:940S\n:25:NL91ABNA0417164300\n:28C:1").error?.k).toBe("import.otherFormat");
    expect(readBankFile("123456789\tEUR\t20270112\t10,00\t20,00\t20270112\t10,00\tSEPA").error?.k).toBe("import.otherFormat");
  });

  it("undoes an approved bill until it is on a statement", () => {
    const s = go(start(), manager, { type: "bill.decide", billId: "b2", approved: true }, { type: "bill.paid", billId: "b2" }, { type: "bill.reopen", billId: "b2" });
    expect(s.bills.find((b) => b.id === "b2")?.status).toBe("approved");
    expect(go(s, manager, { type: "bill.reopen", billId: "b2" }).bills.find((b) => b.id === "b2")?.status).toBe("review");
    const settled: State = { ...s, statements: [{ id: "S-1", ownerId: "o1", month: "2026-12", at: NOW, lines: [{ kind: "cost", ref: "b2", label: "", cents: -1 }] }] };
    expect(() => go(settled, manager, { type: "bill.reopen", billId: "b2" })).toThrow("error.onStatement");
  });
});

it("shares a home's service costs between leases that ran at the same time", () => {
  const s = only(lease({ id: "L-a", start: "2026-01-01", end: "2026-12-31" }), lease({ id: "L-b", residentId: "r2", start: "2026-01-01", end: "2026-12-31" }));
  const drafts = settlementDrafts(s, 2026, [{ label: "Cleaning", cents: 100000, homeIds: ["h6"] }], "2027-01-13");
  expect(drafts.map((d) => [d.lines[0].cents, d.shared])).toEqual([[50000, true], [50000, true]]);
});

it("brings a task on the 31st back on the 31st after a short month", () => {
  expect(nextDue("2027-01-31", "month", "2027-01-31", 31)).toBe("2027-02-28");
  expect(nextDue("2027-02-28", "month", "2027-02-28", 31)).toBe("2027-03-31");
});

it("links a phoned-in repair to a renter who has no account yet", () => {
  const s = go(start(), manager, { type: "ticket.log", homeId: "h6", description: "Tap", trade: "plumbing", urgency: "routine", roomId: "living" });
  expect(s.tickets[0].residentId).toBe("r6");
});

it("keeps invoices of a shared lease visible to both", () => {
  expect(invoicesOf(start(), "r7").map((i) => i.id)).toContain("F-2004");
  expect(viewFor(start(), marcus).residents).toHaveLength(2);
});

describe("payment.online", () => {
  const online = (cents: number, backCents = 0, on = "2026-06-01") => ({ type: "payment.online" as const, invoiceId: "F-X", ref: "tr_1", cents, backCents, on, reference: "tr_1" });
  const boss = { role: "manager" as const, id: "m1" };
  const start = () => { const s = initialState(); return { ...s, invoices: [{ id: "F-X", residentId: "r1", month: "2026-06", due: "2026-06-01", lines: [{ label: "Rent", cents: 10000 }], status: "open" as const, remindedAt: [] }, ...s.invoices] }; };
  const run = (s: ReturnType<typeof initialState>, c: Command) => apply(s, c, { actor: boss, now: "2026-06-10T10:00:00Z" });
  const of = (s: ReturnType<typeof initialState>) => s.invoices.find((i) => i.id === "F-X")!;

  it("always adds up to what the provider kept", () => {
    let s = run(start(), online(10000));
    expect(of(s)).toMatchObject({ status: "paid" });
    expect(run(s, online(10000))).toBe(s);
    s = run(s, online(10000, 2500));
    expect(of(s)).toMatchObject({ status: "open", payments: [{ cents: 10000, on: "2026-06-01" }, { cents: -2500, on: "2026-06-10" }] });
    s = run(s, online(10000)); // the chargeback was reversed
    expect(balanceOf(of(s))).toBe(0);
    expect(of(s).status).toBe("paid");
  });
  it("tells the managers when money goes back", () => {
    const paid = run(start(), online(10000));
    expect(noticesFor(paid, run(paid, online(10000, 10000))).map((n) => [n.to.role, n.subject.k])).toEqual([["manager", "mail.moneyBack"]]);
  });
  it("undoes a payment together with its refund, for good", () => {
    let s = run(run(start(), online(10000)), online(10000, 2500));
    s = run(s, { type: "payment.remove", invoiceId: "F-X", paymentId: of(s).payments![1].id });
    expect(of(s).payments).toEqual([]);
    expect(run(s, online(10000))).toBe(s);
  });
});

describe("just after midnight", () => {
  it("lets the office make the statement of the month that has just begun", () => {
    // 00:30 on 1 February in Amsterdam, still January in Greenwich.
    const now = "2027-01-31T23:30:00.000Z";
    let s = initialState(new Date(now));
    s = apply(s, { type: "payments.record", rows: [{ invoiceId: "F-2001", cents: 100, on: "2027-02-01", reference: "" }] }, { actor: manager, now });
    const totalCents = statementTotal({ lines: draftStatement(s, "o1", "2027-02") });
    expect(apply(s, { type: "statement.publish", ownerId: "o1", month: "2027-02", totalCents }, { actor: manager, now }).statements[0].month).toBe("2027-02");
  });
});
