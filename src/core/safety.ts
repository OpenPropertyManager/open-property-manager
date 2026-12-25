import type { Key } from "@/i18n/catalog";
import { fold } from "./text";
import type { Msg, Trade } from "./types";

/**
 * Safety runs before anything else, on every message, and never depends on a
 * language model. Texts are fixed so they can be reviewed by a professional.
 * False alarms are accepted; missed hazards are not. Patterns are written
 * without accents because the input is folded first (see `fold`).
 */

export const HAZARDS = ["carbon_monoxide", "gas", "fire", "electric", "flood"] as const;
export type HazardId = (typeof HAZARDS)[number];
export type Hazard = { id: HazardId; title: Msg; message: Msg; steps: Msg[]; trade: Trade; gas: boolean };

const RULES: { id: HazardId; trade: Trade; gas: boolean; match: (t: string) => boolean }[] = [
  {
    id: "carbon_monoxide", trade: "heating", gas: true,
    match: (t) => /carbon monoxide|koolmonoxide|kolenmonoxide|karbon ?monoksit|\bco[- ]?(alarm|detector|melder|dedektor)/.test(t),
  },
  {
    id: "gas", trade: "heating", gas: true,
    match: (t) =>
      /gas\s?(leak|lek|lucht|geur)|ruik.{0,20}\bgas\b|(smell|smells|smelling|odou?r|stinks?).{0,20}\bgas\b|\bgas\b.{0,15}(smell|odou?r|ruik)|gaz (kok|kacag|siz)|\bgaz\b.{0,12}kok/.test(t),
  },
  {
    id: "fire", trade: "electrical", gas: false,
    match: (t) =>
      /\b(on fire|fire in|there'?s a fire|flames|brand(?! ?new)|brandt|burning|smoke(?!\s?(alarm|detector))|rook(?!melder)|vlammen)\b|yangin|alev|yaniyor|\bduman(?! ?(dedektor|alarm))/.test(t),
  },
  {
    id: "electric", trade: "electrical", gas: false,
    match: (t) =>
      (/water|leak|lek|wet\b|drip|druppel|\bnat\b|\bsu\b|sizint|siziyor|islak|damla|damli/.test(t) && /socket|outlet|fuse box|electric|stopcontact|meterkast|light fitting|elektri|priz|sigorta kutusu/.test(t)) ||
      /electric shock|got a shock|\bsparks?\b|sparking|vonk|schok (gekregen|gehad)|kivilcim|elektrik carp/.test(t),
  },
  {
    id: "flood", trade: "plumbing", gas: false,
    match: (t) =>
      /flood|\bburst|overstrom|gesprongen|pouring|gushing|water everywhere|staat (alles )?blank|ceiling.{0,20}(collaps|sagging)|plafond.{0,20}(instort|naar beneden)|su bast|boru patla|her yer su/.test(t),
  },
];

export function detectHazard(input: string): Hazard | null {
  const text = fold(input);
  const rule = RULES.find((r) => r.match(text));
  return rule ? hazardOf(rule.id) : null;
}

/** The fixed instructions for a hazard. */
export function hazardOf(id: HazardId): Hazard {
  const rule = RULES.find((r) => r.id === id)!;
  const key = (part: string) => `hazard.${rule.id}.${part}` as Key;
  return {
    id: rule.id,
    trade: rule.trade,
    gas: rule.gas,
    title: { k: key("title") },
    message: { k: key("message") },
    steps: [{ k: key("step1") }, { k: key("step2") }, { k: key("step3") }],
  };
}
