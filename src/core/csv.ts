import type { ImportRow, Msg, State } from "./types";

export const COLUMNS = ["name", "email", "phone", "street", "number", "postalCode", "city", "leaseStart"] as const;
/** With a rent, the lease is created too. */
export const OPTIONAL = ["rent", "serviceCosts"] as const;
export const SAMPLE_CSV = `name,email,phone,street,number,postalCode,city,leaseStart,rent,serviceCosts
Lotte Vermeer,lotte@example.com,0612345678,Lindengracht,44A,1015 KJ,Waterstad,2027-02-01,1025.00,64.00
Emre Demir,emre@example.com,0687654321,Havenkade,12,1019 AB,Waterstad,2027-02-15,1180.00,86.50
Sam de Boer,sam-at-example.com,0611112222,Havenkade,14,1019 AB,Waterstad,2027-02-15,1180.00,86.50`;

export const MAX_ROWS = 500;

/** Small CSV reader: quotes, escaped quotes, comma or semicolon (Excel in Europe). */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "");
  const head = src.split(/\r?\n/, 1)[0] ?? "";
  const sep = head.split(";").length > head.split(",").length ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  row.push(cell);
  rows.push(row);
  return rows.filter((r) => r.some((x) => x.trim()));
}

/** Reads 1.234,56 and 1,234.56 alike: the last separator with one or two digits behind it is the decimal mark. */
export function readAmount(raw: string): number | null {
  const s = raw.replace(/[^\d.,+-]/g, "");
  const m = s.match(/^([+-]?)([\d.,]*?\d)(?:[.,](\d{1,2}))?([+-]?)$/);
  if (!m) return null;
  const cents = Number(m[2].replace(/[.,]/g, "")) * 100 + Number((m[3] ?? "").padEnd(2, "0"));
  return m[1] === "-" || m[4] === "-" ? -cents : cents;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const validDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);

/** One set of rules for the preview and for the import itself. */
export function checkRow(row: ImportRow, taken: Set<string>): Msg | null {
  for (const key of ["name", "street", "number", "postalCode", "city"] as const)
    if (!row[key]) return { k: "import.missing", p: { field: { k: `import.${key}` } } };
  if (!EMAIL.test(row.email)) return { k: "import.badEmail" };
  if (taken.has(row.email.toLowerCase())) return { k: "import.duplicate" };
  if (!validDate(row.leaseStart)) return { k: "import.badDate" };
  for (const cents of [row.rentCents, row.serviceCents]) if (cents !== undefined && !(Number.isInteger(cents) && cents >= 0 && cents <= 10_000_000)) return { k: "import.badAmount" };
  return null;
}

export type ImportPreview = { error?: Msg; rows: { row: ImportRow; problem: Msg | null }[] };

export function previewImport(text: string, state: Pick<State, "residents">): ImportPreview {
  const [head, ...body] = parseCsv(text);
  if (!head) return { error: { k: "import.empty" }, rows: [] };
  const place = (c: string) => head.findIndex((h) => h.trim().toLowerCase().replace(/[\s_]/g, "") === c.toLowerCase());
  const index = COLUMNS.map(place);
  const [rent, service] = OPTIONAL.map(place);
  // An amount that cannot be read becomes NaN, which checkRow refuses.
  const cents = (cells: string[], i: number) => (i >= 0 && cells[i]?.trim() ? (readAmount(cells[i]) ?? NaN) : undefined);
  const missing = COLUMNS.filter((_, i) => index[i] < 0);
  if (missing.length) return { error: { k: "import.columns", p: { columns: missing.join(", ") } }, rows: [] };
  if (!body.length) return { error: { k: "import.empty" }, rows: [] };
  if (body.length > MAX_ROWS) return { error: { k: "import.tooMany", p: { max: MAX_ROWS } }, rows: [] };

  const taken = new Set(state.residents.map((r) => r.email.toLowerCase()));
  return {
    rows: body.map((cells) => {
      const row = Object.fromEntries(COLUMNS.map((c, i) => [c, (cells[index[i]] ?? "").trim().slice(0, 120)])) as unknown as ImportRow;
      const amounts = { rentCents: cents(cells, rent), serviceCents: cents(cells, service) };
      if (amounts.rentCents !== undefined) row.rentCents = amounts.rentCents;
      if (amounts.serviceCents !== undefined) row.serviceCents = amounts.serviceCents;
      const problem = checkRow(row, taken);
      if (!problem) taken.add(row.email.toLowerCase());
      return { row, problem };
    }),
  };
}
