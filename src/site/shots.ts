import type { StaticImageData } from "next/image";
import type { Lang } from "@/core/types";
import enOverview from "./shots/en/overview.webp";
import enPhone from "./shots/en/phone.webp";
import enAssign from "./shots/en/assign.webp";
import enSafety from "./shots/en/safety.webp";
import enBank from "./shots/en/bank.webp";
import enStatement from "./shots/en/statement.webp";
import enSign from "./shots/en/sign.webp";
import enInspect from "./shots/en/inspect.webp";
import enAssignSmall from "./shots/en/assign-small.webp";
import enSafetySmall from "./shots/en/safety-small.webp";
import enBankSmall from "./shots/en/bank-small.webp";
import enStatementSmall from "./shots/en/statement-small.webp";
import enSignSmall from "./shots/en/sign-small.webp";
import enInspectSmall from "./shots/en/inspect-small.webp";
import nlOverview from "./shots/nl/overview.webp";
import nlPhone from "./shots/nl/phone.webp";
import nlAssign from "./shots/nl/assign.webp";
import nlSafety from "./shots/nl/safety.webp";
import nlBank from "./shots/nl/bank.webp";
import nlStatement from "./shots/nl/statement.webp";
import nlSign from "./shots/nl/sign.webp";
import nlInspect from "./shots/nl/inspect.webp";
import nlAssignSmall from "./shots/nl/assign-small.webp";
import nlSafetySmall from "./shots/nl/safety-small.webp";
import nlBankSmall from "./shots/nl/bank-small.webp";
import nlStatementSmall from "./shots/nl/statement-small.webp";
import nlSignSmall from "./shots/nl/sign-small.webp";
import nlInspectSmall from "./shots/nl/inspect-small.webp";
import trOverview from "./shots/tr/overview.webp";
import trPhone from "./shots/tr/phone.webp";
import trAssign from "./shots/tr/assign.webp";
import trSafety from "./shots/tr/safety.webp";
import trBank from "./shots/tr/bank.webp";
import trStatement from "./shots/tr/statement.webp";
import trSign from "./shots/tr/sign.webp";
import trInspect from "./shots/tr/inspect.webp";
import trAssignSmall from "./shots/tr/assign-small.webp";
import trSafetySmall from "./shots/tr/safety-small.webp";
import trBankSmall from "./shots/tr/bank-small.webp";
import trStatementSmall from "./shots/tr/statement-small.webp";
import trSignSmall from "./shots/tr/sign-small.webp";
import trInspectSmall from "./shots/tr/inspect-small.webp";

export type Picture = { wide: StaticImageData; small: StaticImageData };
type Shots = { overview: StaticImageData; phone: StaticImageData } & Record<"assign" | "safety" | "bank" | "statement" | "sign" | "inspect", Picture>;

/** Pictures of the demo in each language, also as it looks on a phone. Make them again with `npx tsx scripts/screenshots.ts`. */
export const SHOTS: Record<Lang, Shots> = {
  en: {
    overview: enOverview, phone: enPhone,
    assign: { wide: enAssign, small: enAssignSmall },
    safety: { wide: enSafety, small: enSafetySmall },
    bank: { wide: enBank, small: enBankSmall },
    statement: { wide: enStatement, small: enStatementSmall },
    sign: { wide: enSign, small: enSignSmall },
    inspect: { wide: enInspect, small: enInspectSmall },
  },
  nl: {
    overview: nlOverview, phone: nlPhone,
    assign: { wide: nlAssign, small: nlAssignSmall },
    safety: { wide: nlSafety, small: nlSafetySmall },
    bank: { wide: nlBank, small: nlBankSmall },
    statement: { wide: nlStatement, small: nlStatementSmall },
    sign: { wide: nlSign, small: nlSignSmall },
    inspect: { wide: nlInspect, small: nlInspectSmall },
  },
  tr: {
    overview: trOverview, phone: trPhone,
    assign: { wide: trAssign, small: trAssignSmall },
    safety: { wide: trSafety, small: trSafetySmall },
    bank: { wide: trBank, small: trBankSmall },
    statement: { wide: trStatement, small: trStatementSmall },
    sign: { wide: trSign, small: trSignSmall },
    inspect: { wide: trInspect, small: trInspectSmall },
  },
};
