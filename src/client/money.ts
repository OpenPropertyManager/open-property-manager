/** What someone typed, "985,50" or "985.50", in cents. Anything else is 0, which the core refuses. */
export const toCents = (s: FormDataEntryValue | null | undefined) => Math.round(Number(String(s ?? "").trim().replace(",", ".")) * 100) || 0;
export const fromCents = (cents: number) => (cents / 100).toFixed(2);
