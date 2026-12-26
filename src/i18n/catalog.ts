import { core } from "./core";
import { files } from "./files";
import { frame } from "./frame";
import { office } from "./office";
import { papers } from "./papers";
import { ui } from "./ui";
import type { Lang, Text } from "@/core/types";

const catalog = { ...core, ...ui, ...office, ...papers, ...frame, ...files };
export type Key = keyof typeof catalog;
export const isKey = (k: string): k is Key => Object.hasOwn(catalog, k);

export const LANGS: { id: Lang; label: string }[] = [
  { id: "en", label: "English" },
  { id: "nl", label: "Nederlands" },
];
const COLUMN: Record<Lang, 0 | 1> = { en: 0, nl: 1 };
const LOCALE: Record<Lang, string> = { en: "en-IE", nl: "nl-NL" };

export const formatMoney = (cents: number, lang: Lang) => new Intl.NumberFormat(LOCALE[lang], { style: "currency", currency: "EUR" }).format(cents / 100);
export const formatDate = (iso: string, lang: Lang) => new Intl.DateTimeFormat(LOCALE[lang], { day: "numeric", month: "short", year: "numeric", ...(iso.length === 10 && { timeZone: "UTC" }) }).format(new Date(iso));
export const formatTime = (iso: string, lang: Lang) => new Intl.DateTimeFormat(LOCALE[lang], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
export const formatMonth = (month: string, lang: Lang) => new Intl.DateTimeFormat(LOCALE[lang], { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`));

export function formatAgo(iso: string, lang: Lang, now = Date.now()) {
  const minutes = Math.round((new Date(iso).getTime() - now) / 60000);
  const rtf = new Intl.RelativeTimeFormat(LOCALE[lang], { numeric: "auto" });
  if (Math.abs(minutes) < 60) return rtf.format(minutes, "minute");
  if (Math.abs(minutes) < 60 * 24) return rtf.format(Math.round(minutes / 60), "hour");
  if (Math.abs(minutes) < 60 * 24 * 60) return rtf.format(Math.round(minutes / 1440), "day");
  return rtf.format(Math.round(minutes / 43200), "month");
}

/** Values the core marks as money or a date are formatted in the reader's language. */
function value(v: Text | number, lang: Lang): string {
  if (typeof v === "number") return String(v);
  if (typeof v !== "string") return say(v, lang);
  if (/^#eur:-?\d+$/.test(v)) return formatMoney(Number(v.slice(5)), lang);
  if (/^#date:\d{4}-\d{2}-\d{2}/.test(v)) return formatDate(v.slice(6), lang);
  if (/^#month:\d{4}-\d{2}$/.test(v)) return formatMonth(v.slice(7), lang);
  return v;
}

export function say(text: Text, lang: Lang): string {
  if (typeof text === "string") return text;
  const row = catalog[text.k];
  if (!row) return "";
  return row[COLUMN[lang]].replace(/\{(\w+)\}/g, (all, name: string) => (text.p && name in text.p ? value(text.p[name], lang) : all));
}
