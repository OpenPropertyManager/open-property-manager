import type { Key } from "@/i18n/catalog";
import { fold } from "./text";
import type { Message, Msg, Trade } from "./types";

/**
 * Safety runs before anything else, on every message, and never depends on a
 * language model. Texts are fixed so they can be reviewed by a professional.
 * False alarms are accepted; missed hazards are not. Patterns are written
 * without accents because the input is folded first (see `fold`).
 * The app speaks English and Dutch. The Turkish words stay: understanding a
 * warning in one more language costs nothing, and missing it might.
 */

export const HAZARDS = ["carbon_monoxide", "gas", "fire", "electric", "flood", "other"] as const;
export type HazardId = (typeof HAZARDS)[number];
export type Hazard = { id: HazardId; title: Msg; message: Msg; steps: Msg[]; trade: Trade; gas: boolean };

/** Things made of glass or stone crack without any water, and a lamp that is on is not a fire. */
const BRITTLE = /\b(ruit|ruiten|raam|ramen|glas|tegel|tegels|spiegel|lamp|lampje|stop|stoppen|zekering|vaas|cam|fayans)\b/;
const LAMP_ON = /\b(\w*lamp\w*|licht\w*|\w*[es]licht(je|jes)?|led\w*|isik\w*|isig\w*|ampul\w*|gosterge\w*)\b((?!\ben\b|\bve\b|\bmaar\b|[,.!?;]).){0,40}?(\bbrandt\b|\bbranden\b|\byaniyor\w*)/g;
const PIPE = "(leiding|buis|buizen|pijp|slang|kraan|boiler|geyser|radiator|ketel|tank|riool)";

/** Things on a wall or ceiling with power on them. */
const POINT = "(light ?switch|switch|lights?|lamp\\w*|lichtknop\\w*|schakelaar\\w*|verlichting|light fixture|light fitting|stopcontact\\w*|socket\\w*|outlet\\w*)";
/** A few words in the same part of the sentence: "the tap leaks and the light is broken" is about two things. */
const NEAR = "((?!\\b(and|en|but|maar)\\b|[,.;]).){0,30}";
const PLUG = "(socket|outlet|plug|fuse ?box|stopcontact|stekker|meterkast)";
/** Spelling mistakes that would hide a danger. */
const clean = (t: string) => t.replace(/\bgass\b/g, "gas").replace(/\b(smel|smeel|smeell|smlel|smells?s)\b/g, "smell").replace(/\belectric water heater/g, "electric heater");

const RULES: { id: HazardId; trade: Trade; gas: boolean; match: (t: string) => boolean }[] = [
  {
    id: "carbon_monoxide", trade: "heating", gas: true,
    match: (t) => /carbon ?monoxide|koolstof ?mono|koolmono|kolenmono|karbon ?monoksit|\bco[- ]?(alarm|detector|melder|dedektor|vergift|poison|meter|danger|gevaar|level|ppm)|\bppm\b/.test(t) ||
      // A flame that burns yellow, or people who feel ill near an appliance that burns gas.
      /\b(yellow|orange|gele?|oranje) (flame|vlam)|\b(flame|vlam)\w*.{0,15}\b(yellow|orange|geel|oranje)\b/.test(t) ||
      (/headache|dizzy|nausea|faint|duizelig|hoofdpijn|misselijk|flauwvall/.test(t) && /boiler|heater|geiser|geyser|ketel|kachel|\bcv\b|stove/.test(t)),
  },
  {
    id: "gas", trade: "heating", gas: true,
    match: (t) =>
      /gas\s?(leak|lek|lucht|geur)|ruik.{0,20}\bgas\b|(smell|smells|smelling|odou?r|stinks?).{0,20}\bgas\b|\bgas\b.{0,15}(smell|odou?r|ruik|stink|stank)|\bgassy\b|\bgas\w*\b.{0,15}(hiss|\bsist\b|\bsissen)|(hiss|\bsist\b|\bsissen)\w*.{0,20}\bgas|gaz (kok|kac|siz)|\bgaz\b.{0,15}(kok|kac|siz)|\bgas\b.{0,15}(leak|lek|alarm|escap|ontsnap)|(leak|lek|escap|ontsnap)\w*.{0,15}\bgas\b|(kacir|sizdir)\w*.{0,12}\bgaz\b/.test(t) ||
      /\bgas(?!ket)\w*.{0,12}(\blek|\bleak)|\bgas ?(alarm|melder|detector)\w*.{0,20}(gaat|going|goes|went|beep|piep)|(\bhit|drill|geboord|geraakt|doorboord|damaged|beschadigd)\w*.{0,25}\bgas ?(pipe|line|leiding|buis)|\bgas ?(pipe|line|leiding|buis)\w*.{0,20}(\bhit|drill|geboord|geraakt|doorboord|damaged|beschadigd)/.test(t) ||
      // How gas smells to people who do not know it is gas.
      /rotten eggs?|rotte eieren|rot ei\b|curuk yumurta/.test(t),
  },
  {
    id: "fire", trade: "electrical", gas: false,
    match: (all) => {
      // Asking to smoke is not smoke.
      const t = all.replace(/\b(can|may|could) (i|we) smoke\b|\b(to|not|neighbou?rs?|people|who|they) smoke\b/g, " ").replace(LAMP_ON, " ");
      // "Fire" and "brand" alone are enough. Words like fire door, brand new and brandverzekering are not.
      return /\bfire\b(?![ -]?(alarm|door|escape|exit|extinguisher|blanket|drill|safety|insurance|place|wood|proof|department))|\bflames?\b|\bburning\b|\bburnt? smell|smells? (of |like )?(something )?burn|\bsmoke\b(?! ?(alarm|detector))|\bbrand\b(?![ -]?(new|nieuw|blusser|deur|trap|verzekering|name))|\bbrandt\b(?! niet)|\bbrand(lucht|geur|je)\b|schroei|\brook\b|\brook(lucht|ontwikkeling|wolk)|\bvlam(men)?\b|\bvuur\b(?!werk)|\bin de fik\b|(cable|wire|plug|socket|outlet|machine|dryer|toaster|oven|charger|heater|fan|appliance)s? (is|are|was|were|started) smoking|(smoke|fire|brand|rook) ?(alarm|detector|melder)s?\b.{0,30}(going off|goes off|went off|won'?t stop|gaat af|ging af|blijft (af)?gaan|loeit)|yangin|alev|yaniyor|yanik kok|ates (al|cik)|tutustu|\bduman(?! ?(dedektor|alarm))|duman (dedektor|alarm)\w* (cal|ot)uyor/.test(t) ||
        /\b(ruik|stink|geur|lucht)\w*.{0,20}(aangebrand|verbrand)|(aangebrand|verbrand)\w*.{0,15}(geur|lucht)/.test(t);
    },
  },
  {
    id: "electric", trade: "electrical", gas: false,
    match: (t) =>
      // "lek" sits inside every "elektrisch", so it only counts at the start of a word.
      (/water|leak|(?<!e)lek(?!ker)|wet\b|drip|druppel|\bnat\b|\bsu\b|sizint|siziyor|islak|damla|damli/.test(t) && /socket|outlet|fuse box|electric|stopcontact|meterkast|light fitting|elektri|priz|sigorta kutusu/.test(t)) ||
      new RegExp(`(drip|leak|druppel|(?<!e)lek(?!ker)|loopt|stroomt|komt|coming|running|pouring)\\w*${NEAR}\\b${POINT}\\b|\\b(lamp|light|lights|lampen)\\b.{0,12}(drip|leak|druppel|lekt)`).test(t) && /water|leak|drip|rain|regen|druppel|(?<!e)lek/.test(t) ||
      new RegExp(`${PLUG}\\w*.{0,20}\\b(hot|heet|warm|buzz\\w*|zoem\\w*|bromt|knetter\\w*|crackl\\w*|black|zwart|smok\\w*)\\b|\\b(hot|hete|warme|buzzing|zwarte) ${PLUG}`).test(t) ||
      /\b(loose|hanging|losse|hangende) (electric(al)? |stroom|elektra)?(wires?|dra(ad|den))\b|\b(wires?|dra(ad|den))\b.{0,8}(hang|sticking out|exposed|bare|steken|steekt|bloot)|\bzapped\b|staat stroom op|\boptater\b|(felt|feel|voel\w*).{0,12}(electricity|stroom)\b|(bare|exposed|live) (electric(al)? )?wiring/.test(t) ||
      /electric shock|electrocut|stroomstoot|onder stroom|got (a|an electric) shock|got shocked|(gives?|gave|giving|get|getting) (me |us |you )?(a |an )?(electric )?shocks?\b|(bare|exposed|live) wire|(blote|blootliggende) (stroom)?dra(ad|den)|ciplak kablo|acikta(ki)? kablo|\bsparks?\b|sparking|vonk|\bschok(ken|je)?\b.{0,12}(gekregen|gehad|van|bij)|(kreeg|krijg|kregen|geeft|gaf)\w*.{0,15}\bschok(ken|je)?\b|kivilcim|elektrik carp/.test(t) ||
      /(socket|outlet|plug|fuse ?box|cable|cord|charger|adapter|wire|wiring|stopcontact|stekker|meterkast|\w*snoer|kabel|\blader|\bpriz\w*|\bfis\w{0,3}\b|kablo).{0,20}(melt|smelt|gesmolten|\beri(yor|di|mis))|(melt|smelt|gesmolten)\w*.{0,15}(socket|outlet|plug|cable|wire|stopcontact|stekker|snoer|kabel)/.test(t),
  },
  {
    id: "flood", trade: "plumbing", gas: false,
    match: (t) =>
      /flood|\bburst(?! ?(out|into|van))|overstrom|gushing|(water|it).{0,15}pouring|pouring.{0,25}(water|ceiling|wall|floor)|water everywhere|everywhere.{0,10}water|under water|underwater|staat.{0,25}(blank|onder water|vol water)|\bonder water\b|overal.{0,8}water|water overal|(stroomt?|gutst?|giet|spuit|streaming|running|flowing|coming).{0,30}(ceiling|plafond|muur|muren|wanden|walls?)\b|(ceiling|plafond).{0,20}(stroomt|gutst|giet|spuit|collaps|sagging|fall|fell|instort|ingestort|naar beneden)|su bast|su basi|\bboru\w*.{0,8}patla|her yer su|her taraf su|tavandan.{0,20}su.{0,12}(ak|bos|gel)|su.{0,15}tavandan|su icinde kal/.test(t) ||
      /\bwater\b.{0,20}\b(spray|squirt|shoot|spuit|gutst|spat)\w*|\b(spraying|squirting|spuit|gutst|spat)\b.{0,20}\bwater\b|\bwater\b.{0,20}(komt|loopt|valt).{0,20}(plafond|muur)|(komt|loopt|valt).{0,12}\bwater\b.{0,25}(plafond|muur)|fiskir|\bsu(lar)?\b.{0,12}her (yer|taraf)|her (yer|taraf)\w*.{0,12}\bsu(lar)?\b|tavan\w*.{0,15}(cok|dus)/.test(t) ||
      // Water that cannot be stopped. A toilet that keeps running is a repair.
      (!/toilet|\bwc\b/.test(t) && /(can'?t|cannot|can not|won'?t|doesn'?t|not) stop.{0,15}\bwater\b|\bwater\b.{0,15}((won'?t|doesn'?t|does not|will not|not) stop|keeps (coming|rising|pouring)|stopt niet|niet (te )?(stoppen|gestopt|dicht)|blijft (maar )?(komen|stromen|stijgen))/.test(t)) ||
      /ceiling.{0,15}\b(came|comes|coming) (down|in)\b|(everything|whole \w+|entire \w+) (is )?(getting )?(soaked|soaking|drenched)|\balles (is |wordt )?(nat|drijfnat)\b|\b(alles|keuken|badkamer|kamer|huis|gang) loopt onder\b|met stralen|\b(pipe|boiler|radiator|tank)\b.{0,20}explod/.test(t) ||
      new RegExp(`${PIPE}\\w*.{0,25}(gesprongen|gebarsten|geknapt)|(gesprongen|gebarsten|geknapte?)\\b.{0,15}${PIPE}`).test(t) || (/gesprongen/.test(t) && !BRITTLE.test(t)),
  },
  {
    // Last, for anything else that people call dangerous themselves. Asking if something is dangerous is a question.
    id: "other", trade: "general", gas: false,
    match: (t) =>
      /\b(it'?s|it is|this is|that'?s|that is|very|really|extremely) (\w+ )?dangerous|\b(het|dit|dat) is (\w+ )?(levens)?gevaarlijk|\b(erg|heel|zeer) gevaarlijk|levensgevaar|life.?threatening|\b(this is|it'?s|have) an emergency\b(?! (exit|number|light))|\bnoodgeval\b|(stuck|trapped) (in|inside) (the |an? )?(lift|elevator)|(lift|elevator)\b.{0,30}\b(inside|trapped)|vast in de lift|(lift|elevator).{0,20}opgesloten|\b(am|are|is|i'?m|child|kid|baby|son|daughter) (locked|trapped) (in|inside)\b|(kind|baby|zoon|dochter|moeder|vader|ik).{0,12}(zit|zitten|is) opgesloten|(trying|tries|try) to break in|\bbreaking in|\bintruder|\binbreker|probeert.{0,20}in te breken|\b(knife|gun|weapon|pistool)\b|\bcollapsing\b|about to (collapse|fall)|(balcony|balkon|roof|\bdak|wall|muur|gevel).{0,30}(collaps|instort|ingestort|valt naar beneden)|\b(help me|help!+|someone is (hurt|injured)|gewond)\b/.test(t) && !/\b(not|niet|isn't) (\w+ )?(dangerous|gevaarlijk|an emergency)|geen noodgeval/.test(t),
  },
];

export function detectHazard(input: string): Hazard | null {
  const text = clean(fold(input).replace(/[‘’]/g, "'"));
  const rule = RULES.find((r) => r.match(text));
  return rule ? hazardOf(rule.id) : null;
}

const SMELL = /\b(smell\w*|odou?r|stink\w*|stank|ruik\w*|ruikt|geur\w*|lucht|luchtje)\b/;
const GAS = /\bgas\b(?! ?(bill|meter|stove|fornuis|rekening|company))/;
const HOUR = 36e5;
/** "Right above the socket" goes on about the water. "Two sockets are dead" is another problem. */
const GOES_ON = /^(and |en |also |ook )?(it'?s |it is |het is )?(right |just |directly |close |precies |vlak |net |recht )?(it|that|this|above|over|next|near|close|onto|into|on|from|by|het|dat|dit|boven|naast|bij|op|langs|uit|door|tegen|in)\b/;

/**
 * The same check, also for a danger told in pieces: "a strange smell", then "like gas".
 * Looks at the last two messages from the past hour, since the last alarm. `said` is what raised it.
 */
export function detectHazardIn(messages: Message[], text: string, now: string): { hazard: Hazard; said: string } | null {
  const alone = detectHazard(text);
  if (alone) return { hazard: alone, said: text };
  const before = messages.slice(messages.findLastIndex((m) => m.tone === "danger") + 1)
    .flatMap((m) => (m.from === "tenant" && typeof m.text === "string" && Date.parse(now) - Date.parse(m.at) < HOUR && !detectHazard(m.text) ? [m.text] : []))
    .slice(-2);
  if (!before.length) return null;
  const said = [...before, text].join(". ");
  const [earlier, last] = [before.join(". "), text].map((s) => clean(fold(s)));
  if ((SMELL.test(earlier) && GAS.test(last)) || (GAS.test(earlier) && SMELL.test(last))) return { hazard: hazardOf("gas"), said };
  const together = detectHazard(said);
  if (!together || (["electric", "flood"].includes(together.id) && !GOES_ON.test(last))) return null;
  return { hazard: together, said };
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
