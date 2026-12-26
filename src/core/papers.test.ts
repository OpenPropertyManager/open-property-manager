import { describe, expect, it } from "vitest";
import { say } from "@/i18n/catalog";
import { fileIds, viewFor } from "./access";
import { ledger, ledgerCsv } from "./ledger";
import { noticesFor } from "./notices";
import { draftStatement } from "./owners";
import { before, differenceOf, fingerprint, documentsOf, fillTemplate, settlementDrafts, signedByAll, templatesOf } from "./papers";
import { balanceOf, invoicesOf, lateFeeFor, matchPayments, openCharges, readBankFile } from "./rent";
import { initialState } from "./seed";
import { dayOf } from "./time";
import type { Actor, Command, FileRef, State } from "./types";
import { apply } from "./workflow";

const NOW = "2027-01-13T10:00:00.000Z";
const manager: Actor = { role: "manager", id: "m1" };
const noor: Actor = { role: "tenant", id: "r1" };
const daan: Actor = { role: "tenant", id: "r2" };
const marcus: Actor = { role: "tenant", id: "r4" };
const lena: Actor = { role: "tenant", id: "r7" };
const start = () => initialState(new Date(NOW));
const run = (s: State, actor: Actor, ...commands: Command[]) => commands.reduce((x, c) => apply(x, c, { actor, now: NOW }), s);
const at = (s: State, now: string, actor: Actor, c: Command) => apply(s, c, { actor, now });
const PDF: FileRef = { id: "0c8b1c1e-file", mime: "application/pdf", size: 1200 };
const JPG: FileRef = { id: "0c8b1c1e-photo", mime: "image/jpeg", size: 1200 };
const doc = (over: object = {}): Command => ({ type: "document.save", document: { name: "Lease", kind: "lease", residentId: "r2", shared: true, file: PDF, sign: false, ...over } });

describe("documents", () => {
  it("shows a renter only what is shared with them or their home", () => {
    const s = run(start(), manager, doc(), doc({ name: "Private note", shared: false }), doc({ name: "House rules", residentId: undefined, homeId: "h2" }));
    expect(viewFor(s, daan).documents.map((d) => d.name)).toEqual(["House rules", "Lease"]);
    expect(viewFor(s, noor).documents.map((d) => d.id)).toEqual(["D-3", "D-4", "D-5", "D-7", "D-1"]);
    expect(viewFor(s, { role: "contractor", id: "c1" }).documents).toEqual([]);
    expect(viewFor(s, { role: "owner", id: "o1" }).documents).toEqual([]);
    expect(fileIds(viewFor(s, daan)).has(PDF.id)).toBe(true);
    expect(fileIds(viewFor(s, noor)).has(PDF.id)).toBe(false);
  });

  it("asks everyone on the lease to sign, once, and then never changes", () => {
    let s = run(start(), manager, doc({ residentId: "r4", sign: true, shared: false }));
    const id = s.documents[0].id;
    expect(s.documents[0]).toMatchObject({ signers: ["r4", "r7"], shared: true, homeId: "h4" });
    expect(noticesFor(start(), s).map((n) => [n.to.id, n.subject.k])).toEqual([["r4", "mail.sign"], ["r7", "mail.sign"]]);
    expect(() => run(s, noor, { type: "document.sign", documentId: id, name: "Noor", of: fingerprint(s.documents[0]) })).toThrow("error.forbidden");
    s = run(s, marcus, { type: "document.sign", documentId: id, name: "Marcus Reed", of: fingerprint(s.documents[0]) });
    expect(signedByAll(s.documents[0])).toBe(false);
    expect(() => run(s, marcus, { type: "document.sign", documentId: id, name: "Marcus Reed", of: fingerprint(s.documents[0]) })).toThrow("error.status");
    expect(() => run(s, manager, doc({ id, residentId: "r4" }))).toThrow("error.signed");
    s = run(s, lena, { type: "document.sign", documentId: id, name: "Lena Reed", of: fingerprint(s.documents[0]) });
    expect(signedByAll(s.documents[0])).toBe(true);
  });

  it.each([[{ file: undefined }, "error.emptyDocument"], [{ file: { ...PDF, mime: "text/html" } }, "error.file"], [{ file: { ...PDF, id: "../../etc" } }, "error.file"], [{ file: { ...PDF, size: 9e9 } }, "error.file"], [{ residentId: undefined, sign: true }, "error.signer"], [{ expires: "2027-02-30" }, "error.dates"], [{ residentId: "nobody" }, "error.notFound"]])("refuses %j", (over, error) => {
    expect(() => run(start(), manager, doc(over))).toThrow(error);
  });

  it("fills in a template in each language and leaves a line for what is unknown", () => {
    const s = start();
    const text = fillTemplate(s, { k: "tpl.lease.body" }, "r4", "en", "2027-01-13");
    expect(text).toContain("Renter: Marcus Reed, Lena Reed");
    expect(text).toContain("Rent: €985.00 per month");
    expect(text).not.toMatch(/\{\{|\}\}/);
    expect(fillTemplate(s, { k: "tpl.lease.body" }, "r4", "nl", "2027-01-13")).toContain("Verhuurder: Waterstad Homes");
    // Someone without a lease has no rent yet. A typed name can't pull in another field.
    expect(fillTemplate(s, "{{rent}} {{renter}} {{nonsense}}", "r6", "en", "2027-01-13")).toBe("__________ Tim Bos {{nonsense}}");
    s.residents[5].name = "{{iban}}";
    expect(fillTemplate(s, "{{renter}}", "r6", "en", "2027-01-13")).toBe("{{iban}}");
  });

  it("changes an example template and brings it back", () => {
    const s = run(start(), manager, { type: "template.save", template: { id: "lease", name: "Ours", kind: "lease", body: "Hi {{renter}}", sign: true } }, { type: "template.save", template: { name: "Extra", kind: "letter", body: "x", sign: false } });
    expect(templatesOf(s).map((t) => (typeof t.name === "string" ? t.name : t.id))).toEqual(["Ours", "reference", "addendum", "Extra"]);
    expect(templatesOf(run(s, manager, { type: "template.remove", templateId: "lease" }))[0].name).toEqual({ k: "tpl.lease" });
  });
});

describe("inspections", () => {
  const begun = () => run(start(), manager, { type: "inspection.start", homeId: "h4", kind: "out", on: "2027-01-13" });
  const rate = (s: State, condition: "good" | "bad" = "good") => s.inspections[0].items.reduce((x, i) => run(x, manager, { type: "inspection.item", inspectionId: s.inspections[0].id, itemId: i.id, condition, note: "", photos: i.id === "living" ? [JPG] : [] }), s);

  it("goes from room to room, and shares the report when it is finished", () => {
    let s = begun();
    const id = s.inspections[0].id;
    expect(s.inspections[0]).toMatchObject({ renterIds: ["r4", "r7"], items: expect.arrayContaining([expect.objectContaining({ id: "general" })]) });
    expect(before(s, s.inspections[0])?.id).toBe("V-2");
    expect(() => run(s, manager, { type: "inspection.finish", inspectionId: id })).toThrow("error.rooms.open");
    expect(() => run(s, manager, { type: "inspection.start", homeId: "h4", kind: "check", on: "2027-01-13" })).toThrow("error.inspectionOpen");
    s = rate(s, "bad");
    expect(viewFor(s, marcus).inspections.map((i) => i.id)).toEqual(["V-2"]);
    expect(fileIds(viewFor(s, marcus)).has(JPG.id)).toBe(false);
    const done = run(s, manager, { type: "inspection.finish", inspectionId: id });
    expect(noticesFor(s, done).map((n) => n.to.id)).toEqual(["r4", "r7"]);
    expect(fileIds(viewFor(done, lena)).has(JPG.id)).toBe(true);
    expect(viewFor(done, noor).inspections.map((i) => i.id)).toEqual(["V-1"]);
    expect(() => run(done, manager, { type: "inspection.item", inspectionId: id, itemId: "living", note: "x", photos: [] })).toThrow("error.status");
    const signed = run(done, lena, { type: "inspection.sign", inspectionId: id, name: "Lena Reed", remark: "The wall was like that" });
    expect(signed.inspections[0].signatures[0]).toMatchObject({ residentId: "r7", remark: "The wall was like that" });
    expect(() => run(signed, manager, { type: "inspection.reopen", inspectionId: id })).toThrow("error.signed");
    expect(run(done, manager, { type: "inspection.reopen", inspectionId: id }).inspections[0].doneAt).toBeUndefined();
  });

  it("limits photos, and only takes pictures", () => {
    const s = begun();
    const item = (photos: FileRef[]): Command => ({ type: "inspection.item", inspectionId: s.inspections[0].id, itemId: "living", condition: "good", note: "", photos });
    expect(() => run(s, manager, item(Array(7).fill(JPG)))).toThrow("error.photos");
    expect(() => run(s, manager, item([PDF]))).toThrow("error.image");
    expect(() => run(s, marcus, item([]))).toThrow("error.forbidden");
  });
});

describe("service costs", () => {
  const lease = (over: object) => ({ id: "L-9", residentId: "r2", homeId: "h2", start: "2020-01-01", end: "", rentCents: 100000, serviceCents: 5000, depositCents: 0, dueDay: 1, ...over });
  const only = (...leases: object[]): State => ({ ...start(), invoices: [], leases: leases as State["leases"] });
  const costs = [{ label: "Cleaning", cents: 120000, homeIds: ["h1", "h2"] }];

  it("splits over homes and days, and leaves empty days with the landlord", () => {
    const s = only(lease({ end: "2026-06-30" }), lease({ id: "L-10", residentId: "r3", start: "2026-10-01" }), lease({ id: "L-11", residentId: "r4", homeId: "h9" }));
    const drafts = settlementDrafts(s, 2026, costs, "2027-01-13");
    expect(drafts.map((d) => [d.leaseId, d.days, d.of, d.lines[0]?.cents])).toEqual([["L-9", 181, 365, 29753], ["L-10", 92, 365, 15123], ["L-11", 365, 365, undefined]]);
    expect(drafts[0]).toMatchObject({ estimated: true, advanceCents: 6 * 5000 });
  });

  it("waits until the year is over, except for someone who left", () => {
    expect(settlementDrafts(only(lease({})), 2027, costs, "2027-01-13")).toEqual([]);
    expect(settlementDrafts(only(lease({ end: "2027-01-10" })), 2027, costs, "2027-01-13")).toHaveLength(1);
    expect(settlementDrafts(only(lease({ start: "2027-01-01" })), 2026, costs, "2027-01-13")).toEqual([]);
  });

  it("counts the advances on real invoices, not the rent, and not cancelled ones", () => {
    let s: State = only(lease({}));
    s = run(s, manager, { type: "rent.run", month: "2026-01", leaseIds: ["L-9"] }, { type: "rent.run", month: "2026-02", leaseIds: ["L-9"] });
    s = run(s, manager, { type: "invoice.cancel", invoiceId: s.invoices[0].id, reason: "x" });
    s = run(s, manager, { type: "invoice.lower", invoiceId: s.invoices[1].id, cents: 100, reason: "x" });
    expect(settlementDrafts(s, 2026, costs, "2027-01-13")[0]).toMatchObject({ advanceCents: 12 * 5000, estimated: true, corrected: true });
  });

  it("makes an invoice for who pays extra, a refund for who paid too much, and settles once", () => {
    const base = only(lease({}), lease({ id: "L-10", residentId: "r1", homeId: "h1" }));
    const settle: Command = { type: "service.settle", year: 2026, costs, advances: [{ leaseId: "L-9", cents: 50000 }, { leaseId: "L-10", cents: 72000 }] };
    const s = run(base, manager, settle);
    expect(s.settlements.map((x) => [x.leaseId, differenceOf(x), Boolean(x.invoiceId)])).toEqual([["L-9", 10000, true], ["L-10", -12000, false]]);
    expect(s.invoices).toHaveLength(1);
    expect(balanceOf(s.invoices[0])).toBe(10000);
    expect(() => run(s, manager, settle)).toThrow("error.settle");
    expect(noticesFor(base, s).map((n) => [n.to.id, n.subject.k])).toEqual([["r2", "mail.invoice"], ["r1", "mail.service"]]);
    expect(viewFor(s, noor).settlements.map((x) => x.leaseId)).toEqual(["L-10"]);
    // The settlement invoice never stands in for the rent of that month.
    expect(openCharges(s, "2027-01").map((c) => c.lease.id)).toContain("L-9");

    const back = run(s, manager, { type: "service.refunded", settlementId: s.settlements[1].id });
    expect(draftStatement(back, "o1", "2027-01").find((l) => l.ref.startsWith("refund:"))).toMatchObject({ kind: "correction", homeId: "h1", cents: -12000 });
    expect(() => run(back, manager, { type: "service.cancel", settlementId: s.settlements[1].id })).toThrow("error.settled");
    const undone = run(s, manager, { type: "service.cancel", settlementId: s.settlements[0].id });
    expect(undone.invoices[0].status).toBe("cancelled");
    expect(undone.settlements).toHaveLength(1);
    // Cancelling the invoice itself has the same result.
    expect(run(s, manager, { type: "invoice.cancel", invoiceId: s.invoices[0].id, reason: "x" }).settlements).toHaveLength(1);
  });

  it.each([[{ costs: [] }, "error.required"], [{ costs: [{ ...costs[0], homeIds: [] }] }, "error.costHomes"], [{ costs: [{ ...costs[0], cents: 1.5 }] }, "error.amount"], [{ advances: [] }, "error.settle"], [{ advances: [{ leaseId: "L-9", cents: -1 }] }, "error.amount"], [{ year: 2030 }, "error.settle"]])("refuses %j", (over, error) => {
    expect(() => run(only(lease({})), manager, { type: "service.settle", year: 2026, costs, advances: [{ leaseId: "L-9", cents: 0 }], ...over } as Command)).toThrow(error);
  });
});

describe("several renters on one lease", () => {
  it("shares invoices and names, not contact details or invoices from before", () => {
    const s = start();
    const view = viewFor(s, lena);
    expect(view.residents.map((r) => [r.name, r.email])).toEqual([["Lena Reed", "lena@example.com"], ["Marcus Reed", ""]]);
    expect(view.invoices.map((i) => i.id)).toEqual(["F-2004", "F-1904", "F-1804"]);
    s.residents.find((r) => r.id === "r7")!.leaseStart = "2027-02-01";
    expect(invoicesOf(s, "r7")).toEqual([]);
    expect(invoicesOf(s, "r1").every((i) => i.residentId === "r1")).toBe(true);
  });

  it("recognises a payment from either of them", () => {
    const s = start();
    s.invoices.find((i) => i.id === "F-2004")!.status = "open";
    const file = readBankFile("date,name,amount,reference\n2027-01-10,L Reed Lena,1143.50,rent");
    expect(matchPayments(s, file.lines)[0]).toMatchObject({ sure: true, parts: [{ invoiceId: "F-2004" }] });
  });

  it("goes on for the others when one leaves", () => {
    const later = run(start(), manager, { type: "resident.moveOut", residentId: "r4", on: "2027-01-31" });
    expect(later.leases.find((l) => l.id === "L-4")).toMatchObject({ residentId: "r4", coIds: ["r7"], end: start().leases[3].end });
    const gone = run(start(), manager, { type: "resident.moveOut", residentId: "r4" });
    expect(gone.leases.find((l) => l.id === "L-4")).toMatchObject({ residentId: "r7", coIds: [], end: start().leases[3].end });
    expect(viewFor(gone, lena).invoices.map((i) => i.id)).toEqual(["F-2004", "F-1904", "F-1804"]);
    expect(run(gone, manager, { type: "resident.moveOut", residentId: "r7" }).leases.find((l) => l.id === "L-4")!.end).toBe("2027-01-13");
  });

  it("only takes people from the same home who have no other lease", () => {
    const save = (coIds: string[]): Command => ({ type: "lease.save", lease: { ...start().leases[0], coIds } });
    expect(() => run(start(), manager, save(["r2"]))).toThrow("error.coRenter");
    const moved = start();
    moved.residents[1].homeId = "h1";
    expect(() => run(moved, manager, save(["r2"]))).toThrow("error.leaseOverlap");
  });
});

describe("late fees", () => {
  const remind: Command = { type: "invoice.remind", invoiceId: "F-2003" };
  const fee: Command = { type: "invoice.fee", invoiceId: "F-2003" };
  it("needs a reminder and the days in the settings, and comes once", () => {
    expect(() => run(start(), manager, fee)).toThrow("error.lateFee");
    const s = run(start(), manager, remind);
    expect(() => at(s, "2027-01-26T10:00:00.000Z", manager, fee)).toThrow("error.lateFee");
    const late = at(s, "2027-01-27T10:00:01.000Z", manager, fee);
    const i = late.invoices.find((x) => x.id === "F-2003")!;
    expect(i.lines.at(-1)).toEqual({ label: { k: "line.late" }, cents: 4000 });
    expect(noticesFor(s, late).map((n) => n.subject.k)).toEqual(["mail.fee"]);
    expect(() => at(late, "2027-02-27T10:00:00.000Z", manager, fee)).toThrow("error.lateFee");
    expect(lateFeeFor({ ...s.settings, lateFeeCents: 0 }, s.invoices.find((x) => x.id === "F-2003")!, "2027-03-01T10:00:00.000Z")).toBe(0);
  });
});

describe("time zone", () => {
  it("starts the day where the organisation is", () => {
    expect(dayOf("2027-01-13T23:30:00.000Z")).toBe("2027-01-14");
    expect(dayOf("2027-07-13T22:30:00.000Z")).toBe("2027-07-14");
    expect(dayOf("2027-01-13T23:30:00.000Z", "America/New_York")).toBe("2027-01-13");
    const paid = at(start(), "2027-01-13T23:30:00.000Z", manager, { type: "invoice.paid", invoiceId: "F-2001" });
    expect(paid.invoices.find((i) => i.id === "F-2001")!.payments![0].on).toBe("2027-01-14");
  });
  it("refuses a zone that does not exist", () => {
    expect(() => run(start(), manager, { type: "settings.save", settings: { ...start().settings, timeZone: "Mars/Olympus" } })).toThrow("error.zone");
  });
});

describe("money that arrives online", () => {
  it("is never refused, not even for an invoice that was paid or cancelled in the meantime", () => {
    const row = { type: "payment.online" as const, invoiceId: "F-2001", ref: "tr_1", cents: 1000, backCents: 0, on: "2027-01-13", reference: "x" };
    const cancelled = run(start(), manager, { type: "invoice.cancel", invoiceId: "F-2001", reason: "x" }, row);
    expect(balanceOf(cancelled.invoices.find((i) => i.id === "F-2001")!)).toBe(-1000);
    const paid = run(start(), manager, { type: "invoice.paid", invoiceId: "F-2001" }, row, row);
    expect(balanceOf(paid.invoices.find((i) => i.id === "F-2001")!)).toBe(-1000);
    expect(() => run(paid, manager, { type: "payments.record", rows: [{ invoiceId: "F-2001", cents: 1000, on: "2027-01-13", reference: "x" }] })).toThrow("error.status");
  });
});

describe("export for the accountant", () => {
  it("lists charges, payments and bills in the period, safe to open in a spreadsheet", () => {
    const s = start();
    s.invoices[0].payments = [{ id: "p1", cents: 100, on: "2027-01-12", reference: '=HYPERLINK("http://x")' }];
    const lines = ledger(s, "2027-01-01", "2027-01-31");
    expect(lines.filter((l) => l.type === "invoice" && l.number === "F-2001").reduce((x, l) => x + l.cents, 0)).toBe(114350);
    expect(lines.some((l) => l.number === "F-1901")).toBe(false);
    const nl = ledgerCsv(s, lines, (t) => say(t, "nl"), true);
    expect(nl).toContain("2027-01-01;Factuurregel;F-2001;Noor Jansen;Lindengracht 42B;Huur;985,00");
    expect(nl).toContain(`"'=HYPERLINK(""http://x"")"`);
    expect(ledgerCsv(s, lines, (t) => say(t, "en"), false)).toContain("2027-01-01,Invoice line,F-2001,Noor Jansen,Lindengracht 42B,Rent,985.00");
  });
});

it("never lets a renter's view hold somebody else's papers", () => {
  const s = run(start(), manager, doc({ name: "SECRET", residentId: "r2" }));
  expect(JSON.stringify(viewFor(s, noor))).not.toContain("SECRET");
  expect(documentsOf(s, "r99")).toEqual([]);
});
