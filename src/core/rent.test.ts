import { describe, expect, it } from "vitest";
import { say } from "@/i18n/catalog";
import { viewFor } from "./access";
import { previewImport, readAmount, SAMPLE_CSV } from "./csv";
import { noticesFor } from "./notices";
import { balanceOf, chargeFor, leaseStatus, matchPayments, monthTotals, openCharges, paymentRows, readBankFile, sampleStatement } from "./rent";
import { initialState } from "./seed";
import { invoiceTotal, nextVisit } from "./text";
import type { Actor, Command, Lease, State } from "./types";
import { apply } from "./workflow";

const NOW = "2027-01-13T10:00:00.000Z"; // a Wednesday
const manager: Actor = { role: "manager", id: "m1" };
const start = () => initialState(new Date(NOW));
const go = (s: State, c: Command, actor = manager, now = NOW) => apply(s, c, { actor, now });
const invoice = (s: State, id: string) => s.invoices.find((i) => i.id === id)!;
const lease = (patch: Partial<Lease> = {}): Lease => ({ id: "L-x", residentId: "r6", homeId: "h6", start: "2026-01-01", end: "", rentCents: 100000, serviceCents: 5000, depositCents: 0, dueDay: 1, ...patch });
const save = (patch: Partial<Lease> = {}): Command => ({ type: "lease.save", lease: { ...lease(patch), id: patch.id } });
const run = (s: State, month: string) => go(s, { type: "rent.run", month, leaseIds: openCharges(s, month).map((c) => c.lease.id) });

describe("leases", () => {
  it("knows if a lease has started or ended", () => {
    expect(leaseStatus(lease({ start: "2027-02-01" }), "2027-01-13")).toBe("upcoming");
    expect(leaseStatus(lease({ end: "2027-01-13" }), "2027-01-13")).toBe("active");
    expect(leaseStatus(lease({ end: "2027-01-12" }), "2027-01-13")).toBe("ended");
  });

  it("saves and edits, and never moves a lease to another renter or home", () => {
    const s = go(start(), save({ start: "2027-02-01" }));
    expect(s.leases[0]).toMatchObject({ residentId: "r6", homeId: "h6" });
    const edited = go(s, { type: "lease.save", lease: { ...s.leases[0], residentId: "r1", rentCents: 110000 } });
    expect(edited.leases[0]).toMatchObject({ residentId: "r6", rentCents: 110000 });
    expect(edited.leases).toHaveLength(s.leases.length);
  });

  it.each([
    [{ end: "2025-01-01" }, "error.dates"], [{ start: "2027-02-30" }, "error.dates"], [{ dueDay: 31 }, "error.dueDay"], [{ rentCents: 0 }, "error.amount"], [{ rentCents: 10.5 }, "error.amount"],
    [{ residentId: "r1" }, "error.leaseOverlap"],
  ])("refuses %o", (patch, error) => expect(() => go(start(), save(patch))).toThrow(error));

  it("allows a new lease after the old one ended", () => {
    const s = start();
    const old = s.leases.find((l) => l.residentId === "r4")!;
    const next = new Date(Date.parse(old.end) + 864e5).toISOString().slice(0, 10);
    expect(() => go(s, save({ residentId: "r4", start: old.end }))).toThrow("error.leaseOverlap");
    expect(go(s, save({ residentId: "r4", start: next })).leases).toHaveLength(s.leases.length + 1);
  });

  it("comes along with an import that has a rent column", () => {
    const { rows } = previewImport(SAMPLE_CSV, start());
    const s = go(start(), { type: "residents.import", rows: rows.filter((r) => !r.problem).map((r) => r.row) });
    expect(s.leases.slice(-2)).toMatchObject([{ rentCents: 102500, serviceCents: 6400, start: "2027-02-01" }, { rentCents: 118000, serviceCents: 8650 }]);
    const bad = previewImport(SAMPLE_CSV.replace("1025.00", "a lot"), start());
    expect(bad.rows[0].problem).toEqual({ k: "import.badAmount" });
  });

  it("shows a renter only their own lease, and a contractor none", () => {
    expect(viewFor(start(), { role: "tenant", id: "r1" }).leases.map((l) => l.residentId)).toEqual(["r1"]);
    expect(viewFor(start(), { role: "contractor", id: "c1" }).leases).toEqual([]);
  });
});

describe("rent run", () => {
  it("charges part of a month per day, and nothing outside the lease", () => {
    expect(chargeFor(lease({ start: "2027-02-15" }), "2027-02")).toMatchObject({ days: 14, of: 28, due: "2027-02-15", lines: [{ cents: 50000 }, { cents: 2500 }] });
    expect(chargeFor(lease({ end: "2027-01-10" }), "2027-01")).toMatchObject({ days: 10, of: 31, due: "2027-01-01" });
    expect(chargeFor(lease(), "2028-02")).toMatchObject({ days: 29, of: 29, lines: [{ cents: 100000 }, { cents: 5000 }] });
    expect(chargeFor(lease({ start: "2027-02-01" }), "2027-01")).toBeNull();
    expect(chargeFor(lease({ end: "2026-12-31" }), "2027-01")).toBeNull();
  });

  it("never charges the same month twice", () => {
    const s = run(start(), "2027-02");
    expect(s.invoices.filter((i) => i.month === "2027-02")).toHaveLength(5);
    expect(new Set(s.invoices.map((i) => i.id)).size).toBe(s.invoices.length);
    expect(openCharges(s, "2027-02")).toEqual([]);
    expect(() => go(s, { type: "rent.run", month: "2027-02", leaseIds: s.leases.map((l) => l.id) })).toThrow("error.nothingToCharge");
    // A lease added later is still picked up.
    expect(openCharges(go(s, save({ start: "2027-02-01" })), "2027-02")).toHaveLength(1);
  });

  it("charges nothing after someone moved out", () => {
    const s = go(start(), { type: "resident.moveOut", residentId: "r1" });
    expect(s.leases.find((l) => l.residentId === "r1")!.end).toBe("2027-01-13");
    expect(openCharges(s, "2027-02").some((c) => c.lease.residentId === "r1")).toBe(false);
  });

  it("ignores nonsense months", () => expect(openCharges(start(), "2027-13")).toEqual([]));
});

describe("payments", () => {
  const pay = (s: State, cents: number, invoiceId = "F-2001") => go(s, { type: "payments.record", rows: [{ invoiceId, cents, on: "2027-01-12", reference: "" }] });

  it("goes from open to partly paid to paid, and back", () => {
    const total = invoiceTotal(invoice(start(), "F-2001"));
    const part = pay(start(), 40000);
    expect(invoice(part, "F-2001").status).toBe("open");
    expect(balanceOf(invoice(part, "F-2001"))).toBe(total - 40000);
    const over = pay(part, total);
    expect(invoice(over, "F-2001").status).toBe("paid");
    expect(balanceOf(invoice(over, "F-2001"))).toBe(-40000);
    const paid = pay(part, total - 40000);
    expect(invoice(paid, "F-2001").status).toBe("paid");
    expect(() => pay(paid, 1)).toThrow("error.status");
    const undone = go(paid, { type: "payment.remove", invoiceId: "F-2001", paymentId: invoice(paid, "F-2001").payments![0].id });
    expect(invoice(undone, "F-2001").status).toBe("open");
    expect(balanceOf(invoice(undone, "F-2001"))).toBe(40000);
  });

  it("keeps a question open when it is paid, and closes it after the answer", () => {
    const s = pay(start(), balanceOf(invoice(start(), "F-2004")), "F-2004");
    expect(invoice(s, "F-2004").status).toBe("disputed");
    const answered = go(s, { type: "invoice.resolve", invoiceId: "F-2004", outcome: "corrected", answer: "You're right", correctionCents: 2250 });
    expect(invoice(answered, "F-2004").status).toBe("paid");
    expect(balanceOf(invoice(answered, "F-2004"))).toBe(-2250); // to pay back
  });

  it("adds up the month, and counts old debts as overdue", () => {
    const t = monthTotals(start(), "2027-01", "2027-01-13");
    expect(t.charged).toBe(t.received + t.outstanding);
    expect(t).toMatchObject({ late: 1, overdue: balanceOf(invoice(start(), "F-2003")) });
    expect(monthTotals(start(), "2027-03", "2027-03-01")).toMatchObject({ charged: 0, late: 2 });
  });

  it.each([0, -5, 1.5, NaN])("refuses %s cents", (cents) => expect(() => pay(start(), cents)).toThrow("error.amount"));
  it("refuses payments from the future", () => expect(() => go(start(), { type: "payments.record", rows: [{ invoiceId: "F-2001", cents: 1, on: "2027-02-01", reference: "" }] })).toThrow("error.dates"));
  it("records all lines or none", () => {
    const rows = [{ invoiceId: "F-2001", cents: 100, on: "2027-01-12", reference: "" }, { invoiceId: "F-9", cents: 100, on: "2027-01-12", reference: "" }];
    expect(() => go(start(), { type: "payments.record", rows })).toThrow("error.notFound");
  });
});

describe("bank statement", () => {
  it.each([["1.234,56", 123456], ["1,234.56", 123456], ["985", 98500], ["985,5", 98550], ["+ 985,00", 98500], ["€ 12.00", 1200], ["-310.55", -31055], ["1,025", 102500], ["", null], ["abc", null]])("reads %s", (raw, cents) => expect(readAmount(raw)).toBe(cents));

  it("reads the column names of Dutch banks", () => {
    const ing = `"Datum";"Naam / Omschrijving";"Rekening";"Tegenrekening";"Code";"Af Bij";"Bedrag (EUR)";"Mutatiesoort";"Mededelingen"\n"20270104";"N Jansen";"NL00";"NL11";"GT";"Bij";"1.143,50";"Online";"Huur F-2001"\n"20270105";"Energie BV";"NL00";"NL11";"IC";"Af";"310,55";"Incasso";""`;
    expect(readBankFile(ing).lines).toMatchObject([{ on: "2027-01-04", cents: 114350, name: "N Jansen", text: "Huur F-2001" }]);
    const rabo = `"IBAN/BBAN","Datum","Bedrag","Naam tegenpartij","Omschrijving-1"\n"NL00","2027-01-04","+985,00","Daan Visser","huur"\n"NL00","2027-01-04","-12,00","Shop",""`;
    expect(readBankFile(rabo).lines).toMatchObject([{ cents: 98500, name: "Daan Visser", text: "huur" }]);
  });

  it("recognises day-first and month-first dates, and reports lines it cannot read", () => {
    expect(readBankFile("date,name,amount\n04/01/2027,A B,1\n25/01/2027,A B,1").lines.map((l) => l.on)).toEqual(["2027-01-04", "2027-01-25"]);
    expect(readBankFile("date,name,amount\n01/04/2027,A B,1\n01/25/2027,A B,1").lines.map((l) => l.on)).toEqual(["2027-01-04", "2027-01-25"]);
    expect(readBankFile("date,name,amount\nyesterday,A B,1\n2027-01-04,A B,1")).toMatchObject({ skipped: 1, lines: [{}] });
    expect(readBankFile("a,b\n1,2").error).toMatchObject({ k: "import.columns" });
    expect(readBankFile("").error).toMatchObject({ k: "import.empty" });
  });

  const match = (s: State, rows: string) => matchPayments(s, readBankFile(`date,name,amount,reference\n${rows}`).lines);
  const owed = (id: string) => (balanceOf(invoice(start(), id)) / 100).toFixed(2);

  it("is sure about an invoice number, or a name with the exact amount", () => {
    expect(match(start(), "2027-01-10,Someone Else,100.00,rent F-2001")[0]).toMatchObject({ sure: true, parts: [{ invoiceId: "F-2001", cents: 10000 }] });
    expect(match(start(), `2027-01-10,Mw. NOOR JANSEN,${owed("F-2001")},january`)[0]).toMatchObject({ sure: true, parts: [{ invoiceId: "F-2001" }] });
  });

  it("only suggests when it could be someone else or something else", () => {
    expect(match(start(), "2027-01-10,Noor Jansen,300.00,")[0]).toMatchObject({ sure: false, why: { k: "match.part" } });
    expect(match(start(), `2027-01-10,P de Boer,${owed("F-2003")},`)[0]).toMatchObject({ sure: false, why: { k: "match.amountOnly" }, parts: [{ invoiceId: "F-2003" }] });
    expect(match(start(), `2027-01-10,P Jansen,${owed("F-2001")},`)[0].sure).toBe(false);
    expect(match(start(), "2027-01-10,Garden Centre,42.00,")[0].parts).toEqual([]);
    expect(match(start(), "2027-01-10,Noor Jansen,9999.00,")[0]).toMatchObject({ sure: false, why: { k: "match.over" } });
    expect(match(start(), "2027-01-10,Someone Else,9999.00,")[0].parts).toEqual([]);
  });

  it("splits one transfer over two months, oldest first", () => {
    const s = run(start(), "2027-02");
    const [jan, feb] = [invoice(s, "F-2001"), s.invoices.find((i) => i.month === "2027-02" && i.residentId === "r1")!];
    const [m] = match(s, `2027-01-10,Noor Jansen,${((balanceOf(jan) + balanceOf(feb)) / 100).toFixed(2)},`);
    expect(m).toMatchObject({ sure: true, parts: [{ invoiceId: "F-2001" }, { invoiceId: feb.id }] });
    const after = go(s, { type: "payments.record", rows: paymentRows(m) });
    expect([invoice(after, "F-2001").status, invoice(after, feb.id).status]).toEqual(["paid", "paid"]);
  });

  it("does not use one invoice for two payments", () => {
    const row = `2027-01-10,Noor Jansen,${owed("F-2001")},`;
    const [a, b] = match(start(), `${row}\n${row}`);
    expect([a.sure, b.parts]).toEqual([true, []]);
    expect(a.line.bankId).not.toBe(b.line.bankId);
  });

  it("changes nothing when a statement is imported again", () => {
    const rows = `2027-01-10,Noor Jansen,300.00,F-2001`;
    const once = go(start(), { type: "payments.record", rows: match(start(), rows).flatMap(paymentRows) });
    expect(match(once, rows)[0]).toMatchObject({ known: true, parts: [] });
    expect(go(once, { type: "payments.record", rows: match(start(), rows).flatMap(paymentRows) })).toBe(once);
  });

  it("has a sample with every kind of result", () => {
    const found = matchPayments(start(), readBankFile(sampleStatement(start(), "2027-01-13")).lines);
    expect(found.map((m) => [m.sure, m.parts.length])).toEqual([[true, 1], [false, 1], [false, 0]]);
  });
});

describe("visit dates", () => {
  it.each([
    ["2-pm", "2027-01-13T08:00:00Z", "2027-01-13"], ["2-am", "2027-01-13T10:00:00Z", "2027-01-20"], ["3-am", "2027-01-13T10:00:00Z", "2027-01-14"],
    ["0-am", "2027-01-17T10:00:00Z", "2027-01-18"], ["now", "2027-01-16T23:00:00Z", "2027-01-17"],
  ])("%s seen on %s is %s", (slot, now, day) => expect(nextVisit(slot, now)).toBe(day));
});

describe("notices", () => {
  const noor: Actor = { role: "tenant", id: "r1" };
  const tell = (s: State, c: Command, actor = manager) => { const next = go(s, c, actor); return { next, notices: noticesFor(s, next) }; };
  const subject = (n: { subject: Parameters<typeof say>[0] }) => say(n.subject, "en");

  it("raises an alarm for an emergency", () => {
    const { notices } = tell(start(), { type: "ticket.start", text: "I smell gas in the hallway" }, noor);
    expect(notices).toMatchObject([{ to: { role: "manager" }, alarm: "T-105" }]);
    expect(subject(notices[0])).toBe("EMERGENCY at Lindengracht 42B: Possible gas leak");
  });

  it("follows a repair, and tells the right person each time", () => {
    const steps: [Actor, Command][] = [
      [noor, { type: "ticket.start", text: "Water is dripping under my kitchen sink" }], [noor, { type: "ticket.say", ticketId: "T-105", text: "About the same", choice: "topic.leak.fine" }], [noor, { type: "ticket.submit", ticketId: "T-105" }],
      [manager, { type: "ticket.offer", ticketId: "T-105", contractorId: "c1" }], [{ role: "contractor", id: "c1" }, { type: "job.accept", ticketId: "T-105", slotId: "1-pm" }],
      [{ role: "contractor", id: "c1" }, { type: "job.complete", ticketId: "T-105", note: "New seal", cents: 12000, reference: "X" }], [noor, { type: "ticket.verify", ticketId: "T-105", solved: false }],
    ];
    let s = start();
    const seen = steps.map(([actor, c]) => { const r = tell(s, c, actor); s = r.next; return r.notices.map((n) => `${n.to.role}${n.to.id ? ` ${n.to.id}` : ""}: ${subject(n)}`); });
    expect(seen).toEqual([
      [], [], ["manager: New repair at Lindengracht 42B: Leak"], ["contractor c1: New job at Lindengracht 42B: Leak"],
      ["tenant r1: De Vries Plumbing is coming: Tuesday 19 Jan 2027, 13:00–17:00"], ["tenant r1: Is it solved? Leak"], ["manager: T-105: not solved yet"],
    ]);
  });

  it("warns a contractor when a booked visit is cancelled", () => {
    const { notices } = tell(start(), { type: "ticket.close", ticketId: "T-103", reason: "Fixed itself" });
    expect(notices.map((n) => n.to)).toEqual([{ role: "tenant", id: "r4" }, { role: "contractor", id: "c3" }]);
  });

  it("tells renters about invoices and reminders, not about their own payments", () => {
    expect(noticesFor(start(), run(start(), "2027-02"))).toHaveLength(6);
    expect(tell(start(), { type: "invoice.remind", invoiceId: "F-2003" }).notices.map(subject)).toEqual(["Reminder: invoice F-2003"]);
    expect(tell(start(), { type: "invoice.paid", invoiceId: "F-2003" }).notices).toEqual([]);
  });

  it("never puts what people wrote in a message", () => {
    const { notices } = tell(start(), { type: "ticket.reply", ticketId: "T-104", text: "The door code is 1234" });
    expect(notices).toHaveLength(1);
    expect(JSON.stringify(notices)).not.toContain("1234");
  });
});
