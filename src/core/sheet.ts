import { formatDate, formatMoney, formatMonth, say } from "@/i18n/catalog";
import { statementTotal, sumOf } from "./owners";
import { fillTemplate } from "./papers";
import { PAGE, Pdf, writable, wrapText, type Picture } from "./pdf";
import { balanceOf, paidCents } from "./rent";
import { addressOf, invoiceTotal } from "./text";
import { dayOf } from "./time";
import type { Doc, Invoice, Lang, State, Statement, StatementLine } from "./types";

/** Letters, invoices and statements as PDF, from the same records as the screens. */

export type Sender = { name: string; lines: string[]; color?: string; tagline?: string };
export const LEFT = 56;
export const RIGHT = PAGE.width - 56;
const WIDTH = RIGHT - LEFT;
const BOTTOM = PAGE.height - 84;
const GREY = "#5b6779";

/** A page you fill from top to bottom. It starts a new one by itself. */
export class Sheet {
  readonly pdf: Pdf;
  y = 56;
  readonly color: string;
  constructor(title: string, lang: Lang, private from: Sender) {
    this.pdf = new Pdf(title, lang);
    this.color = from.color ?? "#2159d9";
    this.pdf.block(0, 0, PAGE.width, 6, this.color);
    this.pdf.text(LEFT, this.y + 6, from.name, { size: 17, bold: true, color: this.color });
    if (from.tagline) this.pdf.text(LEFT, this.y + 21, from.tagline, { size: 9, color: GREY });
    from.lines.forEach((l, i) => this.pdf.text(RIGHT, this.y - 2 + i * 12, l, { size: 8.5, color: GREY, align: "right" }));
    this.y += Math.max(44, from.lines.length * 12 + 16);
  }
  /** Room for a piece that should stay together. */
  room(height: number) {
    if (this.y + height <= BOTTOM) return;
    this.pdf.addPage();
    this.pdf.block(0, 0, PAGE.width, 6, this.color);
    this.y = 60;
  }
  gap(height = 12) { this.y += height; }
  title(text: string, sub?: string) {
    for (const l of wrapText(text, WIDTH, 21, true)) { this.room(40); this.pdf.text(LEFT, this.y + 18, l, { size: 21, bold: true }); this.y += 26; }
    if (sub) this.p(sub, { color: GREY });
    this.gap(8);
  }
  h(text: string) { this.room(48); this.gap(8); this.pdf.text(LEFT, this.y + 11, text, { size: 11.5, bold: true, color: this.color }); this.y += 19; }
  p(text: string, { size = 10, color = "#1b2430", bold = false, x = LEFT, width = RIGHT - x }: { size?: number; color?: string; bold?: boolean; x?: number; width?: number } = {}) {
    for (const l of wrapText(text, width, size, bold)) { this.room(size * 1.5); this.pdf.text(x, this.y + size, l, { size, color, bold }); this.y += size * 1.5; }
  }
  list(items: string[]) {
    for (const i of items) { this.room(15); this.pdf.text(LEFT + 2, this.y + 10, "•", { size: 10, color: this.color }); this.p(i, { x: LEFT + 14 }); this.y += 2; }
  }
  /** Addresses, dates and numbers in two columns. */
  facts(rows: [string, string][]) {
    for (let i = 0; i < rows.length; i += 2) {
      const cells = rows.slice(i, i + 2).map(([label, value]) => ({ label, lines: wrapText(value, WIDTH / 2 - 16, 10.5) }));
      const height = 20 + Math.max(...cells.map((c) => c.lines.length)) * 14;
      this.room(height);
      cells.forEach((c, n) => {
        const x = LEFT + (n * WIDTH) / 2;
        this.pdf.text(x, this.y + 8, c.label, { size: 8.5, color: GREY });
        c.lines.forEach((l, k) => this.pdf.text(x, this.y + 22 + k * 14, l, { size: 10.5 }));
      });
      this.y += height + 4;
    }
    this.gap(4);
  }
  /** Every column after the first holds numbers, on the right, unless `words` is set. `share` is how wide each one is. */
  table(head: string[], rows: string[][], share: number[], totals: [string, string][] = [], words = false) {
    const sum = share.reduce((a, b) => a + b, 0);
    const edges = share.map((_, i) => LEFT + (share.slice(0, i).reduce((a, b) => a + b, 0) / sum) * WIDTH);
    const width = (i: number) => (share[i] / sum) * WIDTH - 12;
    const row = (cells: string[], bold = false, color = "#1b2430") => {
      const lines = cells.map((c, i) => wrapText(c, width(i), 9.5, bold));
      const height = Math.max(...lines.map((l) => l.length)) * 13 + 9;
      this.room(height);
      lines.forEach((ls, i) => ls.forEach((l, k) => this.pdf.text(i && !words ? edges[i] + width(i) + 6 : edges[i] + 6, this.y + 14 + k * 13, l, { size: 9.5, bold, color, align: i && !words ? "right" : "left" })));
      this.y += height;
    };
    this.room(60);
    this.pdf.block(LEFT, this.y, WIDTH, 22, "#eef2f9");
    row(head, true, GREY);
    for (const r of rows) { row(r); this.pdf.line(LEFT, this.y, RIGHT, this.y); }
    totals.forEach(([label, value], i) => {
      const last = i === totals.length - 1;
      this.room(24);
      this.pdf.text(RIGHT - 150, this.y + 17, label, { size: last ? 11.5 : 10, bold: last, align: "right" });
      this.pdf.text(RIGHT - 6, this.y + 17, value, { size: last ? 11.5 : 10, bold: last, align: "right" });
      this.y += last ? 26 : 18;
    });
    this.gap(12);
  }
  /** A tinted block for what someone has to know or do. */
  note(text: string) {
    const lines = wrapText(text, WIDTH - 28, 10);
    const height = lines.length * 15 + 18;
    this.room(height + 8);
    this.pdf.block(LEFT, this.y, WIDTH, height, "#eef2f9");
    this.pdf.block(LEFT, this.y, 3, height, this.color);
    lines.forEach((l, i) => this.pdf.text(LEFT + 16, this.y + 19 + i * 15, l));
    this.y += height + 12;
  }
  /** Pictures next to each other, with a caption. */
  pictures(all: { picture: Picture; caption: string }[]) {
    const w = (WIDTH - 16) / 2;
    for (let i = 0; i < all.length; i += 2) {
      const pair = all.slice(i, i + 2);
      const height = Math.max(...pair.map((p) => (w * p.picture.height) / p.picture.width));
      this.room(height + 24);
      pair.forEach((p, k) => { const x = LEFT + k * (w + 16); const h = this.pdf.picture(p.picture, x, this.y, w); this.pdf.text(x, this.y + h + 13, p.caption, { size: 8.5, color: GREY }); });
      this.y += height + 26;
    }
  }
  /** Page numbers and a last line on every page. */
  save(footer: string, page: string) {
    const total = this.pdf.pageCount;
    for (let i = 0; i < total; i++) {
      this.pdf.line(LEFT, PAGE.height - 54, RIGHT, PAGE.height - 54, "#d5dbe5", 0.75, i);
      this.pdf.text(LEFT, PAGE.height - 38, footer, { size: 8, color: GREY }, i);
      this.pdf.text(RIGHT, PAGE.height - 38, `${page} ${i + 1}/${total}`, { size: 8, color: GREY, align: "right" }, i);
    }
    return this.pdf.save();
  }
}

export const iban = (s: string) => s.replace(/(.{4})(?=.)/g, "$1 ");
type Office = Pick<State, "settings">;
export const officeOf = ({ settings: s }: Office): Sender => ({ name: s.orgName, lines: [s.address, s.email, s.phone] });
const finish = (sheet: Sheet, { settings: s }: Office, lang: Lang) => sheet.save([s.orgName, s.email, s.phone].filter(Boolean).join(" · "), say({ k: "pdf.page" }, lang));

/** Null when a name can't be written with the built-in fonts. The page then offers the print dialog. */
const make = (texts: string[], build: () => Uint8Array<ArrayBuffer>) => (texts.every(writable) ? build() : null);

export function invoicePdf(state: State, i: Invoice, lang: Lang) {
  const { settings: s } = state;
  const t = (k: Parameters<typeof say>[0]) => say(k, lang);
  const money = (c: number) => formatMoney(c, lang);
  const renter = state.residents.find((r) => r.id === i.residentId);
  const home = state.homes.find((h) => h.id === (state.leases.find((l) => l.id === i.leaseId)?.homeId ?? renter?.homeId));
  const to = [renter?.name, home && addressOf(home), home && `${home.postalCode} ${home.city}`].filter(Boolean).join("\n");
  const lines = i.lines.map((l) => [t(l.label), money(l.cents)]);
  return make([to, s.orgName, s.address, s.email, ...lines.flat()], () => {
    const sheet = new Sheet(t({ k: "inv.one", p: { id: i.id } }), lang, officeOf(state));
    sheet.p(to);
    sheet.gap(18);
    sheet.title(t({ k: "inv.one", p: { id: i.id } }));
    sheet.facts([[t({ k: "pdf.for" }), i.kind ? t({ k: "svc.title" }) : formatMonth(i.month, lang)], [t({ k: "inv.due" }), formatDate(i.due, lang)]]);
    const paid = paidCents(i);
    sheet.table([t({ k: "pdf.what" }), t({ k: "pdf.amount" })], lines, [3, 1], [[t({ k: "inv.total" }), money(invoiceTotal(i))], ...(paid ? [[t({ k: "pay.received" }), money(paid)], [t({ k: "pay.toPay" }), money(Math.max(0, balanceOf(i)))]] as [string, string][] : [])]);
    if (i.status === "open" && s.iban && balanceOf(i) > 0) sheet.note(t({ k: "inv.howToPay", p: { amount: money(balanceOf(i)), iban: iban(s.iban), name: s.orgName, id: i.id, date: formatDate(i.due, lang) } }));
    return finish(sheet, state, lang);
  });
}

export function statementPdf(state: State, s: Statement, lang: Lang) {
  const t = (k: Parameters<typeof say>[0]) => say(k, lang);
  const money = (c: number) => formatMoney(c, lang);
  const owner = state.owners.find((o) => o.id === s.ownerId)?.name ?? "";
  const line = (l: StatementLine) => { const home = state.homes.find((h) => h.id === l.homeId); return [[t(l.label), [l.on && formatDate(l.on, lang), home && addressOf(home)].filter(Boolean).join(" · ")].filter(Boolean).join("\n"), money(l.cents)]; };
  const income = s.lines.filter((l) => l.kind === "rent" || l.kind === "correction");
  const costs = s.lines.filter((l) => l.kind === "cost");
  const title = t({ k: "stmt.one", p: { month: formatMonth(s.month, lang) } });
  return make([owner, state.settings.orgName, state.settings.address, ...s.lines.flatMap(line)], () => {
    const sheet = new Sheet(title, lang, officeOf(state));
    sheet.title(title, `${owner} · ${s.id} · ${t({ k: "stmt.at", p: { date: formatDate(s.at, lang) } })}`);
    const amount = t({ k: "pdf.amount" });
    if (income.length) sheet.table([t({ k: "stmt.received" }), amount], income.map(line), [3, 1], [[t({ k: "inv.total" }), money(sumOf(s, "rent", "correction"))]]);
    if (costs.length) sheet.table([t({ k: "stmt.costs" }), amount], costs.map(line), [3, 1], [[t({ k: "inv.total" }), money(sumOf(s, "cost"))]]);
    const total = statementTotal(s);
    sheet.table([t({ k: "pdf.what" }), amount], s.lines.filter((l) => l.kind === "fee").map(line), [3, 1], [[t({ k: total < 0 ? "stmt.owes" : "stmt.total" }), money(Math.abs(total))]]);
    return finish(sheet, state, lang);
  });
}

/** A written document, with who signed it. */
export function documentPdf(state: State, d: Doc, lang: Lang) {
  const body = typeof d.body === "object" ? fillTemplate(state, d.body, d.residentId ?? "", lang, dayOf(d.at, state.settings.timeZone)) : (d.body ?? "");
  const name = say(d.name, lang);
  const signed = (d.signatures ?? []).map((s) => say({ k: "sign.by", p: { name: s.name, date: formatDate(s.at, lang) } }, lang));
  return make([body, name, state.settings.orgName, state.settings.address, ...signed], () => {
    const sheet = new Sheet(name, lang, officeOf(state));
    sheet.title(name, formatDate(d.at, lang));
    for (const part of body.split(/\n{2,}/)) {
      const [first, ...rest] = part.split("\n");
      if (/^##\s+/.test(first)) { sheet.h(first.replace(/^##\s+/, "")); if (rest.length) sheet.p(rest.join("\n")); } else sheet.p(part);
      sheet.gap(6);
    }
    if (signed.length) { sheet.h(say({ k: "sign.signatures" }, lang)); sheet.list(signed); }
    return finish(sheet, state, lang);
  });
}
