import type { StaticImageData } from "next/image";
import type { Lang } from "@/core/types";
import enOverview from "./shots/en/overview.webp";
import enPhone from "./shots/en/phone.webp";
import enAssign from "./shots/en/assign.webp";
import enSafety from "./shots/en/safety.webp";
import enBank from "./shots/en/bank.webp";
import enStatement from "./shots/en/statement.webp";
import nlOverview from "./shots/nl/overview.webp";
import nlPhone from "./shots/nl/phone.webp";
import nlAssign from "./shots/nl/assign.webp";
import nlSafety from "./shots/nl/safety.webp";
import nlBank from "./shots/nl/bank.webp";
import nlStatement from "./shots/nl/statement.webp";
import trOverview from "./shots/tr/overview.webp";
import trPhone from "./shots/tr/phone.webp";
import trAssign from "./shots/tr/assign.webp";
import trSafety from "./shots/tr/safety.webp";
import trBank from "./shots/tr/bank.webp";
import trStatement from "./shots/tr/statement.webp";

/** Pictures of the demo in each language. Make them again with `node scripts/screenshots.mjs`. */
export const SHOTS: Record<Lang, Record<"overview" | "phone" | "assign" | "safety" | "bank" | "statement", StaticImageData>> = {
  en: { overview: enOverview, phone: enPhone, assign: enAssign, safety: enSafety, bank: enBank, statement: enStatement },
  nl: { overview: nlOverview, phone: nlPhone, assign: nlAssign, safety: nlSafety, bank: nlBank, statement: nlStatement },
  tr: { overview: trOverview, phone: trPhone, assign: trAssign, safety: trSafety, bank: trBank, statement: trStatement },
};
