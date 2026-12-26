import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { sampleFile } from "@/client/samples";
import { fileIds, viewFor } from "./access";
import { scriptedAgent } from "./agent";
import { Pdf, textWidth, wrapText, writable } from "./pdf";
import { initialState } from "./seed";
import { documentPdf, invoicePdf, statementPdf } from "./sheet";
import type { Actor, Command, FileRef, State } from "./types";
import { apply } from "./workflow";

const NOW = "2027-01-13T10:00:00.000Z";
const start = () => initialState(new Date(NOW));
const manager: Actor = { role: "manager", id: "m1" };
const marcus: Actor = { role: "tenant", id: "r4" };
const yilmaz: Actor = { role: "contractor", id: "c3" };
const FILE: FileRef = { id: "5f1c2d3e-file", mime: "application/pdf", size: 900 };
const go = (s: State, actor: Actor, ...all: Command[]) => all.reduce((x, c) => apply(x, c, { actor, now: NOW, agent: scriptedAgent }), s);
const add = (name: string, over: Partial<Extract<Command, { type: "ticket.attach" }>> = {}): Command => ({ type: "ticket.attach", ticketId: "T-103", name, file: FILE, ...over });
const names = (s: State, actor: Actor) => (viewFor(s, actor).tickets.find((t) => t.id === "T-103")?.files ?? []).map((f) => f.name).filter((n) => typeof n === "string");

const read = async (bytes: Uint8Array) => {
  const doc = await getDocument({ data: bytes.slice(), verbosity: 0 }).promise;
  const pages = await Promise.all(Array.from({ length: doc.numPages }, async (_, i) => (await (await doc.getPage(i + 1)).getTextContent()).items.map((x) => ("str" in x ? x.str : "")).join(" ")));
  return { pages: doc.numPages, text: pages.join(" ").replace(/\s+/g, " "), title: ((await doc.getMetadata()).info as { Title?: string }).Title };
};

describe("files on a repair", () => {
  it("shows each file only to the people it is for", () => {
    let s = go(start(), yilmaz, add("My quote"));
    s = go(s, marcus, add("Photo of the socket"));
    s = go(s, manager, add("For the renter", { seenBy: ["tenant"] }), add("Only us"));
    expect(names(s, manager)).toEqual(["My quote", "Photo of the socket", "For the renter", "Only us"]);
    expect(names(s, marcus)).toEqual(["Photo of the socket", "For the renter"]);
    expect(names(s, yilmaz)).toEqual(["My quote", "Photo of the socket"]);
    expect(viewFor(s, { role: "owner", id: "o1" }).tickets.every((t) => !t.files)).toBe(true);
    // Another contractor who gets the job later never sees the first one's quote.
    const next = { ...s, tickets: s.tickets.map((t) => (t.id === "T-103" ? { ...t, contractorId: "c1" } : t)) };
    expect(names(next, { role: "contractor", id: "c1" })).toEqual(["Photo of the socket"]);
  });

  it("does not let a renter or contractor decide who sees it, or touch what is not theirs", () => {
    const s = go(start(), yilmaz, add("My quote", { seenBy: ["tenant"] }));
    expect(names(s, marcus)).toEqual([]);
    expect(() => go(s, marcus, add("x", { ticketId: "T-104" }))).toThrow("error.forbidden");
    expect(() => go(s, { role: "contractor", id: "c1" }, add("x"))).toThrow("error.forbidden");
    expect(() => go(s, { role: "owner", id: "o1" }, add("x"))).toThrow("error.forbidden");
    const id = s.tickets.find((t) => t.id === "T-103")!.files!.at(-1)!.id;
    expect(() => go(s, marcus, { type: "ticket.detach", ticketId: "T-103", attachmentId: id })).toThrow("error.forbidden");
    expect(names(go(s, yilmaz, { type: "ticket.detach", ticketId: "T-103", attachmentId: id }), manager)).toEqual([]);
    expect(() => go(s, manager, add("x", { file: { ...FILE, mime: "text/html" } }))).toThrow("error.file");
    expect(() => go(s, manager, ...Array(12).fill(add("x")))).toThrow("error.tooManyFiles");
  });

  it("keeps the invoice of a contractor with the bill", () => {
    const s = go(start(), yilmaz, { type: "job.complete", ticketId: "T-103", note: "New cable", cents: 9000, reference: "YE-1", file: FILE });
    const bill = s.bills[0];
    expect(bill.file).toEqual(FILE);
    expect(fileIds(viewFor(s, yilmaz)).has(FILE.id)).toBe(true);
    for (const other of [marcus, { role: "contractor", id: "c1" }, { role: "owner", id: "o1" }] as Actor[]) expect(fileIds(viewFor(s, other)).has(FILE.id)).toBe(false);
    // A correction without a new file keeps the old one.
    expect(go(s, yilmaz, { type: "bill.correct", billId: bill.id, cents: 8000, reference: "YE-1" }).bills[0].file).toEqual(FILE);
  });
});

describe("PDF files", () => {
  it("writes files another program can read, with euro signs and accents", async () => {
    const pdf = new Pdf("Zoë’s (test)", "en");
    pdf.text(50, 50, "Zoë pays €1,250 \\ (rent) – café");
    pdf.addPage();
    pdf.text(50, 50, "Second");
    expect(await read(pdf.save())).toEqual({ pages: 2, text: "Zoë pays €1,250 \\ (rent) – café Second", title: "Zoë’s (test)" });
  });

  it("wraps text within its width, also one very long word", () => {
    const lines = wrapText(`Some words and ${"x".repeat(200)}\nnext`, 200, 10);
    expect(lines.every((l) => textWidth(l, 10) <= 200)).toBe(true);
    expect(lines.join("").replace(/ /g, "")).toBe(`Somewordsand${"x".repeat(200)}next`);
  });

  it("makes invoices, statements and leases with the numbers of the app", async () => {
    const s = start();
    const invoice = await read(invoicePdf(s, s.invoices.find((i) => i.id === "F-2003")!, "en")!);
    expect(invoice.text).toMatch(/Elif Kaya Molenpad 7.*€985\.00.*€1,121\.00.*€500\.00.*€621\.00/);
    expect((await read(statementPdf(s, s.statements[0], "nl")!)).text).toContain("Van Dijk Family");
    const lease = await read(documentPdf(s, s.documents.find((d) => d.id === "D-1")!, "en")!);
    expect(lease.text).toContain("Noor Jansen signed on");
    expect(lease.text).not.toContain("{{");
  });

  it("leaves a name it can't write to the browser, instead of misspelling it", () => {
    const s = start();
    expect(writable("Zoë Müller – €5")).toBe(true);
    expect(writable("Şahin")).toBe(false);
    s.residents[0].name = "Ayşe Yılmaz";
    expect(invoicePdf(s, s.invoices[0], "en")).toBeNull();
  });
});

describe("the sample files", () => {
  beforeAll(() => { vi.stubGlobal("fetch", async (url: string) => new Response(readFileSync(`public${url}`))); });
  afterAll(() => { vi.unstubAllGlobals(); });

  it.each(["en", "nl"] as const)("all exist and say they are made up (%s)", async (lang) => {
    const s = start();
    const refs = [...s.documents.map((d) => d.file), ...s.bills.map((b) => b.file), ...s.tickets.flatMap((t) => (t.files ?? []).map((f) => f.file)), ...s.inspections.flatMap((i) => i.items.flatMap((x) => x.photos))].filter((f) => f !== undefined);
    expect(refs.length).toBeGreaterThan(14);
    for (const ref of refs) {
      const blob = await sampleFile(ref, s, lang);
      expect(blob, ref.id).not.toBeNull();
      if (ref.mime !== "application/pdf") continue;
      const { text } = await read(new Uint8Array(await blob!.arrayBuffer()));
      expect(text, ref.id).toContain(lang === "en" ? "Example for the demo" : "Voorbeeld voor de demo");
      expect(text, ref.id).not.toMatch(/undefined|NaN|\?\?|Invalid/);
    }
    for (const src of s.tickets.flatMap((t) => t.messages.map((m) => m.photo)).filter((p) => p !== undefined)) expect(() => readFileSync(`public/samples/${src.slice(7)}`)).not.toThrow();
  });

  it("an invoice adds up to what the contractor charged", async () => {
    const s = start();
    for (const b of s.bills) {
      const { text } = await read(new Uint8Array(await (await sampleFile(b.file!, s, "en"))!.arrayBuffer()));
      const all = [...text.matchAll(/€([\d,]+\.\d\d)/g)].map((m) => Math.round(Number(m[1].replace(/,/g, "")) * 100));
      const [net, vat, total] = all.slice(-3);
      expect(total).toBe(b.cents);
      expect(net + vat).toBe(total);
      const amounts = all.slice(0, -3).filter((_, i) => i % 2 === 1);
      expect(amounts.reduce((x, y) => x + y, 0)).toBe(net);
      expect(text).toContain(b.reference);
    }
  });

  it("can't be asked for anything else", async () => {
    for (const id of ["sample-../secret", "sample-toString", "sample-nothing"]) expect(await sampleFile({ id, mime: "application/pdf" }, start(), "en")).toBeNull();
  });
});
