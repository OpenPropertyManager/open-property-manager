/**
 * Writes PDF files without a library: text, lines, blocks and JPEG pictures on
 * A4. It uses the fonts every PDF reader has, so files stay a few kilobytes.
 * Those fonts know Western European letters only: check `writable` first.
 */

// Widths of the characters 32 to 126, in thousandths of the font size.
const PLAIN = "278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584".split(" ").map(Number);
const BOLD = "278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584".split(" ").map(Number);
/** Characters outside Latin-1 that the fonts do have, with their code and widths. */
/** The euro sign gets a little room, because some readers draw it wider than others. */
const EXTRA: Record<string, [code: number, plain: number, bold: number]> = {
  "€": [128, 600, 600], "‚": [130, 222, 278], "„": [132, 333, 500], "…": [133, 1000, 1000], "Š": [138, 667, 667], "Œ": [140, 1000, 1000], "Ž": [142, 611, 611],
  "‘": [145, 222, 278], "’": [146, 222, 278], "“": [147, 333, 500], "”": [148, 333, 500], "•": [149, 350, 350], "–": [150, 556, 556], "—": [151, 1000, 1000],
  "™": [153, 1000, 1000], "š": [154, 500, 556], "œ": [156, 944, 944], "ž": [158, 500, 500], "Ÿ": [159, 667, 667],
};
const LATIN: Record<string, number> = { " ": 278, "·": 278, "°": 400, "²": 333, "³": 333, "¹": 333, "×": 584, "±": 584, "½": 834, "¼": 834, "©": 737, "®": 737, "§": 556, "«": 556, "»": 556, "ß": 611, "æ": 889, "Æ": 1000 };

const isLatin = (c: number) => (c >= 32 && c <= 126) || (c >= 160 && c <= 255);
/** Spaces that number and date formatting put in, and other look-alikes. */
const clean = (s: string) => s.normalize("NFC").replace(/[\u2000-\u200a\u202f\t]/g, " ").replace(/[\u2010\u2011]/g, "-").replace(/\u2212/g, "–").replace(/[\u200b-\u200f\u00ad]/g, "");
/** Whether every character can be written. A name like Şahin can't: use the print dialog of the browser then. */
export const writable = (s: string) => [...clean(s)].every((c) => c === "\n" || c === "\r" || c in EXTRA || (c.length === 1 && isLatin(c.charCodeAt(0))));

function widthOf(c: string, bold: boolean): number {
  if (c in EXTRA) return EXTRA[c][bold ? 2 : 1];
  if (c in LATIN) return LATIN[c];
  const base = c.normalize("NFD").charCodeAt(0);
  return (bold ? BOLD : PLAIN)[base - 32] ?? 556;
}
export const textWidth = (s: string, size: number, bold = false) => ([...clean(s)].reduce((sum, c) => sum + widthOf(c, bold), 0) * size) / 1000;

/** Splits text over lines of at most `width`. A word that is too long, such as a web address, is cut. */
export function wrapText(s: string, width: number, size: number, bold = false): string[] {
  const lines: string[] = [];
  for (const part of clean(s).split(/\r?\n/)) {
    let line = "";
    for (let word of part.split(/ +/)) {
      if (line && textWidth(`${line} ${word}`, size, bold) > width) { lines.push(line); line = ""; }
      while (textWidth(word, size, bold) > width && word.length > 1) {
        let n = word.length - 1;
        while (n > 1 && textWidth(word.slice(0, n), size, bold) > width) n--;
        lines.push(word.slice(0, n));
        word = word.slice(n);
      }
      line = line ? `${line} ${word}` : word;
    }
    lines.push(line);
  }
  return lines;
}

const encode = (s: string) =>
  [...clean(s)].map((c) => {
    const code = c in EXTRA ? EXTRA[c][0] : c.charCodeAt(0);
    if (!(c in EXTRA) && !isLatin(code)) return "?";
    return code < 128 && !"()\\".includes(c) ? c : `\\${code.toString(8).padStart(3, "0")}`;
  }).join("");
const utf16 = (s: string) => `<FEFF${[...Array(s.length).keys()].map((i) => s.charCodeAt(i).toString(16).padStart(4, "0")).join("").toUpperCase()}>`;
const n = (x: number) => String(Math.round(x * 100) / 100);
const rgb = (hex: string) => [1, 3, 5].map((i) => n(parseInt(hex.slice(i, i + 2), 16) / 255)).join(" ");

export const PAGE = { width: 595, height: 842 };
export type Style = { size?: number; bold?: boolean; color?: string; align?: "left" | "right" | "center" };
export type Picture = { bytes: Uint8Array; width: number; height: number };

/** Measures from the top left corner, in points: 72 to an inch. */
export class Pdf {
  private pages: string[][] = [];
  private pictures: Picture[] = [];
  constructor(private title: string, private lang: string) { this.addPage(); }

  addPage() { this.pages.push([]); }
  get pageCount() { return this.pages.length; }
  private put(op: string, page = this.pages.length - 1) { this.pages[page].push(op); }

  text(x: number, y: number, s: string, { size = 10, bold = false, color = "#1b2430", align = "left" }: Style = {}, page?: number) {
    const left = align === "left" ? x : x - textWidth(s, size, bold) / (align === "right" ? 1 : 2);
    this.put(`BT /${bold ? "B" : "R"} ${n(size)} Tf ${rgb(color)} rg ${n(left)} ${n(PAGE.height - y)} Td [(${encode(s).replaceAll("\\200", "\\200) -44 (")})] TJ ET`, page);
  }
  line(x1: number, y1: number, x2: number, y2: number, color = "#d5dbe5", width = 0.75, page?: number) {
    this.put(`${rgb(color)} RG ${n(width)} w ${n(x1)} ${n(PAGE.height - y1)} m ${n(x2)} ${n(PAGE.height - y2)} l S`, page);
  }
  block(x: number, y: number, w: number, h: number, color: string) { this.shape([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], color); }
  shape(points: [number, number][], color: string) {
    this.put(`${rgb(color)} rg ${points.map(([x, y], i) => `${n(x)} ${n(PAGE.height - y)} ${i ? "l" : "m"}`).join(" ")} h f`);
  }
  frame(x: number, y: number, w: number, h: number, color = "#d5dbe5", width = 0.75) {
    this.put(`${rgb(color)} RG ${n(width)} w ${n(x)} ${n(PAGE.height - y - h)} ${n(w)} ${n(h)} re S`);
  }
  /** A JPEG in colour. */
  picture(p: Picture, x: number, y: number, w: number) {
    if (!this.pictures.includes(p)) this.pictures.push(p);
    const h = (w * p.height) / p.width;
    this.put(`q ${n(w)} 0 0 ${n(h)} ${n(x)} ${n(PAGE.height - y - h)} cm /P${this.pictures.indexOf(p)} Do Q`);
    return h;
  }

  /** The finished file. */
  save(): Uint8Array<ArrayBuffer> {
    const latin = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
    const objects: Uint8Array[][] = [];
    const add = (...parts: (string | Uint8Array)[]) => objects.push(parts.map((p) => (typeof p === "string" ? latin(p) : p)));
    const first = 6 + this.pictures.length;
    add(`<< /Type /Catalog /Pages 2 0 R /Lang (${this.lang}) /ViewerPreferences << /DisplayDocTitle true >> >>`);
    add(`<< /Type /Pages /Count ${this.pages.length} /Kids [${this.pages.map((_, i) => `${first + i * 2} 0 R`).join(" ")}] >>`);
    add(`<< /Title ${utf16(this.title)} /Producer (Open Property Manager) >>`);
    for (const name of ["Helvetica", "Helvetica-Bold"]) add(`<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`);
    for (const p of this.pictures) add(`<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.bytes.length} >>\nstream\n`, p.bytes, "\nendstream");
    const pictures = this.pictures.map((_, i) => `/P${i} ${6 + i} 0 R`).join(" ");
    this.pages.forEach((ops, i) => {
      const content = ops.join("\n");
      add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.width} ${PAGE.height}] /Resources << /Font << /R 4 0 R /B 5 0 R >> /XObject << ${pictures} >> >> /Contents ${first + i * 2 + 1} 0 R >>`);
      add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    });

    const out: Uint8Array[] = [];
    let at = 0;
    const write = (b: Uint8Array) => { out.push(b); at += b.length; };
    write(latin("%PDF-1.7\n%\xe2\xe3\xcf\xd3\n"));
    const starts = objects.map((parts, i) => {
      const start = at;
      [latin(`${i + 1} 0 obj\n`), ...parts, latin("\nendobj\n")].forEach(write);
      return start;
    });
    const table = at;
    write(latin(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${starts.map((s) => `${String(s).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${table}\n%%EOF\n`));
    const file = new Uint8Array(at);
    let offset = 0;
    for (const b of out) { file.set(b, offset); offset += b.length; }
    return file;
  }
}
