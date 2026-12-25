import { readAmount } from "@/core/csv";

/** What someone typed, "985,50", "985.50" or "1.143,50", in cents. Anything else is 0, which the core refuses. */
export const toCents = (s: FormDataEntryValue | null | undefined) => readAmount(String(s ?? "").trim()) ?? 0;
export const fromCents = (cents: number) => (cents / 100).toFixed(2);
