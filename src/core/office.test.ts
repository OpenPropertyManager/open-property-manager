import { describe, expect, it } from "vitest";
import { mayRun, viewFor } from "./access";
import { previewImport } from "./csv";
import { rankContractors } from "./dispatch";
import { noticesFor } from "./notices";
import { nextDue, overview } from "./overview";
import { draftStatement, statementTotal } from "./owners";
import { balanceOf, matchPayments, openCharges, readBankFile, rentAt, validIban } from "./rent";
import { initialState } from "./seed";
import { invoiceTotal } from "./text";
import type { Actor, Command, State } from "./types";
import { apply } from "./workflow";

const NOW = "2027-01-13T10:00:00.000Z";
const manager: Actor = { role: "manager", id: "m1" };
const noor: Actor = { role: "tenant", id: "r1" };
const vries: Actor = { role: "contractor", id: "c1" };
const van: Actor = { role: "owner", id: "o1" };
const start = () => initialState(new Date(NOW));
const go = (s: State, ...commands: (Command | [Actor, Command])[]) => commands.reduce((x, c) => (Array.isArray(c) ? apply(x, c[1], { actor: c[0], now: NOW }) : apply(x, c, { actor: manager, now: NOW })), s);
const told = (before: State, after: State) => noticesFor(before, after).map((n) => `${n.to.role}:${n.subject.k}`);
const log = (homeId = "h1"): Command => ({ type: "ticket.log", homeId, description: "Tap drips", trade: "plumbing", urgency: "routine", roomId: "kitchen" });
const ID = "T-105";
const booked = (homeId?: string) => go(start(), log(homeId), { type: "ticket.offer", ticketId: ID, contractorId: "c1" }, [vries, { type: "job.accept", ticketId: ID, slotId: "1-pm" }]);
const ticket = (s: State) => s.tickets.find((t) => t.id === ID)!;
const slots = (s: State) => s.contractors.find((c) => c.id === "c1")!.freeSlots;

describe("a repair the manager logs", () => {
  it("belongs to the renter who lives there, who also confirms it", () => {
    const s = go(start(), log());
    expect(ticket(s)).toMatchObject({ residentId: "r1", status: "awaiting_approval", acknowledged: true });
    expect(viewFor(s, noor).tickets.some((t) => t.id === ID)).toBe(true);
  });
  it("works for an empty home, and the manager confirms the result", () => {
    const s = go(booked("h7"), [vries, { type: "job.complete", ticketId: ID, note: "Done", cents: 5000, reference: "A-1" }]);
    expect(ticket(s)).toMatchObject({ residentId: "", status: "awaiting_tenant" });
    expect(noticesFor(start(), s).every((n) => n.to.id !== "")).toBe(true);
    expect(ticket(go(s, { type: "ticket.confirm", ticketId: ID, solved: true })).status).toBe("closed");
    expect(ticket(go(s, { type: "ticket.confirm", ticketId: ID, solved: false }))).toMatchObject({ status: "awaiting_approval", reopened: 1 });
  });
});

describe("a booked visit can change", () => {
  it("moves to another time, and frees the old one", () => {
    const s = booked();
    const other = slots(s).find((x) => x !== "1-pm")!;
    const moved = go(s, [vries, { type: "job.reschedule", ticketId: ID, slotId: other }]);
    expect(ticket(moved).slotId).toBe(other);
    expect(slots(moved)).toContain("1-pm");
    expect(slots(moved)).not.toContain(other);
    expect(told(s, moved)).toContain("tenant:mail.booked");
  });
  it("goes back to the manager when the contractor cannot come", () => {
    const s = booked();
    const off = go(s, [vries, { type: "job.cancel", ticketId: ID, reason: "Ill" }]);
    expect(ticket(off)).toMatchObject({ status: "awaiting_approval", contractorId: undefined, declinedBy: ["c1"] });
    expect(slots(off)).toContain("1-pm");
    expect(told(s, off).sort()).toEqual(["manager:mail.declined", "tenant:mail.visitOff"]);
  });
  it("tells both sides when the manager cancels it", () => {
    const s = booked();
    expect(told(s, go(s, { type: "ticket.withdraw", ticketId: ID })).sort()).toEqual(["contractor:mail.cancelled", "tenant:mail.visitOff"]);
  });
});

describe("contractor bills", () => {
  const done = () => go(booked(), [vries, { type: "job.complete", ticketId: ID, note: "Done", cents: 5000, reference: "A-1" }]);
  const bill = (s: State) => s.bills.find((b) => b.ticketId === ID)!;
  it("are rejected with a reason, corrected, approved and paid", () => {
    const s = done();
    const id = bill(s).id;
    expect(() => go(s, { type: "bill.decide", billId: id, approved: false })).toThrow("error.required");
    const no = go(s, { type: "bill.decide", billId: id, approved: false, reason: "Too high" });
    expect(bill(viewFor(no, vries)).reason).toBe("Too high");
    expect(told(s, no)).toEqual(["contractor:mail.billBack"]);
    const fixed = go(no, [vries, { type: "bill.correct", billId: id, cents: 4000, reference: "A-1" }]);
    expect(bill(fixed)).toMatchObject({ status: "review", cents: 4000, reason: undefined });
    const paid = go(fixed, { type: "bill.decide", billId: id, approved: true }, { type: "bill.paid", billId: id });
    expect(bill(paid).status).toBe("paid");
    expect(() => go(paid, [vries, { type: "bill.correct", billId: id, cents: 1, reference: "x" }])).toThrow("error.status");
  });
  it("cannot be corrected by someone else", () => {
    const s = done();
    expect(mayRun(s, { role: "contractor", id: "c2" }, { type: "bill.correct", billId: bill(s).id, cents: 1, reference: "x" })).toBe(false);
  });
});

describe("invoices", () => {
  const create = (month: string, rent = true): Command => ({ type: "invoice.create", residentId: "r1", rent, month, due: `${month}-01`, lines: [{ label: "Rent", cents: 100000 }] });
  it("never charge the rent of one month twice", () => {
    const s = go(start(), create("2027-04"));
    expect(openCharges(s, "2027-04").some((c) => c.lease.residentId === "r1")).toBe(false);
    expect(() => go(s, create("2027-04"))).toThrow("error.alreadyCharged");
    expect(go(s, create("2027-04", false)).invoices).toHaveLength(s.invoices.length + 1);
  });
  it("can be cancelled while nothing is paid, and the month can then be charged again", () => {
    const s = go(start(), create("2027-04"));
    const id = s.invoices[0].id;
    const off = go(s, { type: "invoice.cancel", invoiceId: id, reason: "Wrong month" });
    expect(balanceOf(off.invoices.find((i) => i.id === id)!)).toBe(0);
    expect(told(s, off)).toEqual(["tenant:mail.invoiceOff"]);
    expect(openCharges(off, "2027-04").some((c) => c.lease.residentId === "r1")).toBe(true);
    const part = go(s, { type: "payments.record", rows: [{ invoiceId: id, cents: 100, on: "2027-01-12", reference: "" }] });
    expect(() => go(part, { type: "invoice.cancel", invoiceId: id, reason: "x" })).toThrow("error.hasPayments");
  });
  it("are lowered with a visible line", () => {
    const s = go(start(), create("2027-04"));
    const lower = go(s, { type: "invoice.lower", invoiceId: s.invoices[0].id, cents: 2500, reason: "No heating" });
    expect(lower.invoices[0].lines).toHaveLength(2);
    expect(invoiceTotal(lower.invoices[0])).toBe(97500);
    expect(() => go(s, { type: "invoice.lower", invoiceId: s.invoices[0].id, cents: 100001, reason: "x" })).toThrow("error.amount");
  });
});

describe("bank files", () => {
  const camt = (iban: string, name: string, text: string, amount: string) => `<?xml version="1.0"?><Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.02"><BkToCstmrStmt><Stmt><Ntry><Amt Ccy="EUR">${amount}</Amt><CdtDbtInd>CRDT</CdtDbtInd><Sts>BOOK</Sts><BookgDt><Dt>2027-01-11</Dt></BookgDt><AcctSvcrRef>ref-${amount}</AcctSvcrRef><NtryDtls><TxDtls><RltdPties><Dbtr><Nm>${name}</Nm></Dbtr><DbtrAcct><Id><IBAN>${iban}</IBAN></Id></DbtrAcct></RltdPties><RmtInf><Ustrd>${text}</Ustrd></RmtInf></TxDtls></NtryDtls></Ntry></Stmt></BkToCstmrStmt></Document>`;
  it("reads CAMT.053 and recognises an account it saw before", () => {
    const s = start();
    const due = s.invoices.find((i) => i.id === "F-2001")!;
    const euros = (balanceOf(due) / 100).toFixed(2);
    const file = readBankFile(camt("NL91ABNA0417164300", "J. Someone", "rent", euros));
    expect(file.error).toBeFalsy();
    expect(file.lines[0]).toMatchObject({ cents: balanceOf(due), on: "2027-01-11", iban: "NL91ABNA0417164300" });
    expect(matchPayments(s, file.lines)[0].sure).toBe(false);
    const known: State = { ...s, invoices: s.invoices.map((i) => (i.id === "F-1901" ? { ...i, payments: [{ id: "p", cents: 1, on: "2026-12-02", reference: "", iban: "NL91ABNA0417164300" }] } : i)) };
    expect(matchPayments(known, file.lines)[0]).toMatchObject({ sure: true, why: { k: "match.account" }, parts: [{ invoiceId: "F-2001" }] });
  });
  it("checks an IBAN", () => {
    expect(validIban("NL91ABNA0417164300")).toBe(true);
    expect(validIban("NL92ABNA0417164300")).toBe(false);
  });
});

describe("rent increases", () => {
  const raise: Command = { type: "rent.increase", from: "2027-07-01", bp: 250, leaseIds: ["L-2"] };
  const lease = (s: State) => s.leases.find((l) => l.id === "L-2")!;
  it("count from their month on, and can be taken back", () => {
    const s = go(start(), raise);
    expect(rentAt(lease(s), "2027-06-30")).toBe(lease(s).rentCents);
    expect(rentAt(lease(s), "2027-07-01")).toBe(100963);
    expect(told(start(), s)).toEqual(["tenant:mail.raise"]);
    expect(rentAt(lease(go(s, { type: "rent.increase.cancel", leaseId: "L-2", from: "2027-07-01" })), "2027-08-01")).toBe(lease(s).rentCents);
  });
  it("refuses a past month", () => expect(() => go(start(), { ...raise, from: "2026-07-01" } as Command)).toThrow("error.raiseDate"));
});

describe("owners", () => {
  it("see their own homes and money, without contact details or messages", () => {
    const view = viewFor(start(), van);
    expect(view.homes.map((h) => h.id).sort()).toEqual(["h1", "h2", "h4", "h5"]);
    expect(view.residents.every((r) => !r.email && !r.phone)).toBe(true);
    expect(view.tickets.every((t) => !t.description && !t.messages.length)).toBe(true);
    expect(view.contractors).toEqual([]);
    expect(mayRun(start(), van, log())).toBe(false);
  });
  it("get every amount on exactly one statement", () => {
    const s = start();
    const lines = draftStatement(s, "o1", "2027-01");
    const total = statementTotal({ lines });
    expect(lines.some((l) => l.kind === "fee" && l.cents < 0)).toBe(true);
    expect(() => go(s, { type: "statement.publish", ownerId: "o1", month: "2027-01", totalCents: total + 1 })).toThrow();
  });
});

describe("tasks", () => {
  it("come back on the same day, or the last one of a short month", () => {
    expect(nextDue("2027-01-31", "month", "2027-02-01")).toBe("2027-02-28");
    expect(nextDue("2025-03-10", "year", "2027-01-13")).toBe("2027-03-10");
  });
});

describe("homes and renters entered by hand", () => {
  const home = { street: "Kade", number: "1", postalCode: "1000 AA", city: "Waterstad" };
  const person = { name: "Lina Berg", email: "lina@example.com", phone: "", leaseStart: "2027-02-01", lang: "nl" as const };
  it("can be added, changed and removed while nothing depends on them", () => {
    const s = go(start(), { type: "home.save", home });
    const h = s.homes.at(-1)!;
    expect(h.at).toBeUndefined();
    expect(() => go(s, { type: "home.save", home })).toThrow("error.homeExists");
    const t = go(s, { type: "resident.save", resident: { ...person, homeId: h.id } });
    const r = t.residents.at(-1)!;
    expect(r).toMatchObject({ status: "imported", lang: "nl" });
    expect(() => go(t, { type: "home.remove", homeId: h.id })).toThrow("error.inUse");
    expect(() => go(t, { type: "resident.save", resident: { ...person, homeId: "h1" } })).toThrow("error.emailUsed");
    expect(go(t, { type: "resident.remove", residentId: r.id }, { type: "home.remove", homeId: h.id }).homes).toHaveLength(7);
    expect(() => go(t, { type: "resident.remove", residentId: "r1" })).toThrow("error.inUse");
  });
  it("keeps equipment when its room goes, and translated names when nothing changed", () => {
    const s = go(start(), { type: "home.rooms", homeId: "h1", rooms: [{ id: "bedroom", name: "" }, { name: "Attic" }] });
    const h = s.homes.find((x) => x.id === "h1")!;
    expect(h.rooms).toHaveLength(2);
    expect(typeof h.rooms[0].name).toBe("object");
    expect(h.assets.every((a) => h.rooms.some((r) => r.id === a.roomId))).toBe(true);
    expect(() => go(start(), { type: "home.rooms", homeId: "h1", rooms: [] })).toThrow("error.rooms");
  });
  it("plans a move-out, and undoes one", () => {
    const later = go(start(), { type: "resident.moveOut", residentId: "r2", on: "2027-03-31" });
    expect(later.residents.find((r) => r.id === "r2")!.status).toBe("active");
    expect(later.leases.find((l) => l.residentId === "r2")!.end).toBe("2027-03-31");
    expect(later.tasks.at(-1)).toMatchObject({ due: "2027-03-31" });
    const gone = go(start(), { type: "resident.moveOut", residentId: "r2" });
    expect(viewFor(gone, { role: "tenant", id: "r2" }).homes[0].rooms).toEqual([]);
    expect(go(gone, { type: "resident.restore", residentId: "r2" }).residents.find((r) => r.id === "r2")!.status).toBe("active");
  });
  it("reads Dutch column names, dates and languages", () => {
    const { rows, error } = previewImport("Naam;E-mail;Telefoon;Straat;Huisnummer;Postcode;Plaats;Ingangsdatum;Huur;Taal\nAnna;anna@example.com;06;Kade;2;1000 AA;Waterstad;01-02-2027;1.143,50;Nederlands", start());
    expect(error).toBeFalsy();
    expect(rows[0]).toMatchObject({ problem: null, row: { leaseStart: "2027-02-01", rentCents: 114350, lang: "nl" } });
  });
});

describe("distance", () => {
  it("does not count when the address is not on the map", () => {
    const s = start();
    const job = { trade: "plumbing", urgency: "routine", needsGasCertificate: false, declinedBy: [] } as const;
    const { candidates, max } = rankContractors({ ...job, declinedBy: [] }, undefined, s.contractors, "2027-01-13T10:00:00.000Z");
    expect(max.travel + max.nearby).toBe(0);
    expect(candidates.every((c) => c.minutes === undefined && c.parts.travel === 0)).toBe(true);
  });
});

describe("questions a person must answer", () => {
  it("go from the chat to the manager", () => {
    let s = go(start(), [noor, { type: "ticket.start", text: "May I keep a parrot on the balcony?" }]);
    expect(s.tickets[0].quickReplies).toContainEqual({ k: "reply.toManager" });
    s = go(s, [noor, { type: "ticket.say", ticketId: ID, text: "Ask my manager", choice: "reply.toManager" }]);
    expect(ticket(s)).toMatchObject({ status: "awaiting_approval", human: true, description: "May I keep a parrot on the balcony?" });
    expect(ticket(s).trade).toBeUndefined();
    expect(overview(s, "2027-01-13").questions).toBe(1);
    expect(told(start(), s)[0]).toMatch(/^manager:/);
  });
  it("get an answer to a contact request", () => {
    const s = go(start(), [noor, { type: "request.send", message: "Can I paint?" }]);
    const id = s.requests.find((r) => r.message === "Can I paint?")!.id;
    const after = go(s, { type: "request.answer", requestId: id, answer: "Yes" });
    expect(viewFor(after, noor).requests.find((r) => r.id === id)).toMatchObject({ resolved: true, answer: "Yes" });
    expect(told(s, after)).toEqual(["tenant:mail.answer"]);
  });
});
