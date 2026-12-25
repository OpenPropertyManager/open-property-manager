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
    match: (t) => /carbon monoxide|koolmono|kolenmono|karbon ?monoksit|\bco[- ]?(alarm|detector|melder|dedektor|vergift|poison)/.test(t),
  },
  {
    id: "gas", trade: "heating", gas: true,
    match: (t) =>
      /gas\s?(leak|lek|lucht|geur)|ruik.{0,20}\bgas\b|(smell|smells|smelling|odou?r|stinks?).{0,20}\bgas\b|\bgas\b.{0,15}(smell|odou?r|ruik)|gaz (kok|kac|siz)|\bgaz\b.{0,15}(kok|kac|siz)|\bgas\b.{0,15}(leak|lek|alarm|escap|ontsnap)|(leak|lek|escap|ontsnap)\w*.{0,15}\bgas\b|(kacir|sizdir)\w*.{0,12}\bgaz\b/.test(t),
  },
  {
    id: "fire", trade: "electrical", gas: false,
    match: (t) =>
      // "Fire" and "brand" alone are enough. Words like fire door, brand new and brandverzekering are not.
      /\bfire\b(?![ -]?(alarm|door|escape|exit|extinguisher|blanket|drill|safety|insurance|place|wood|proof|department))|\bflames?\b|\bburning\b|\bburnt? smell|smells? (of |like )?(something )?burn|\bsmoke\b(?! ?(alarm|detector))|\bbrand\b(?![ -]?(new|nieuw|blusser|deur|trap|verzekering|name))|\bbrandt\b(?! niet)|\bbrand(lucht|geur|je)\b|schroei|\brook\b|\brook(lucht|ontwikkeling|wolk)|\bvlam(men)?\b|\bvuur\b(?!werk)|\bin de fik\b|(smoke|fire|brand|rook) ?(alarm|detector|melder)s?\b.{0,30}(going off|goes off|went off|won'?t stop|gaat af|ging af|blijft (af)?gaan|loeit)|yangin|alev|yaniyor|yanik kok|ates (al|cik)|tutustu|\bduman(?! ?(dedektor|alarm))|duman (dedektor|alarm)\w* (cal|ot)uyor/.test(t),
  },
  {
    id: "electric", trade: "electrical", gas: false,
    match: (t) =>
      (/water|leak|lek|wet\b|drip|druppel|\bnat\b|\bsu\b|sizint|siziyor|islak|damla|damli/.test(t) && /socket|outlet|fuse box|electric|stopcontact|meterkast|light fitting|elektri|priz|sigorta kutusu/.test(t)) ||
      /electric shock|electrocut|stroomstoot|onder stroom|got (a|an electric) shock|got shocked|(bare|exposed|live) wire|(blote|blootliggende) (stroom)?dra(ad|den)|ciplak kablo|acikta(ki)? kablo|\bsparks?\b|sparking|vonk|schok (gekregen|gehad)|kivilcim|elektrik carp/.test(t),
  },
  {
    id: "flood", trade: "plumbing", gas: false,
    match: (t) =>
      /flood|\bburst(?! ?(out|into|van))|overstrom|gesprongen|gushing|(water|it).{0,15}pouring|pouring.{0,25}(water|ceiling|wall|floor)|water everywhere|everywhere.{0,10}water|under water|underwater|staat.{0,25}(blank|onder water|vol water)|\bonder water\b|overal.{0,8}water|water overal|(stroomt?|gutst?|giet|spuit|streaming|running|flowing|coming).{0,30}(ceiling|plafond|muur|wall)|(ceiling|plafond).{0,20}(stroomt|gutst|giet|spuit|collaps|sagging|instort|naar beneden)|su bast|su basi|\bboru\w*.{0,8}patla|her yer su|her taraf su|tavandan.{0,20}su.{0,12}(ak|bos|gel)|su.{0,15}tavandan|su icinde kal/.test(t),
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
