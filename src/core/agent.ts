import { fold, invoiceTotal } from "./text";
import type { HazardId } from "./safety";
import type { AnsweredBy, Draft, Entry, Home, Invoice, QuickReply, RepairDraft, Resident, Text, Ticket, Trade } from "./types";

/**
 * The scripted agent is deterministic: no model, no key, no cost, same answer
 * every time. It sits behind the `HomeAgent` interface so a language model can
 * take its place (see src/server/model-agent.ts) and it is the fallback when
 * the model is unavailable. Safety checks and workflow rules stay outside.
 */

export type AgentInput = {
  text: string;
  /** Catalog key when the tenant tapped a suggested reply instead of typing. */
  choice?: string;
  photo?: string;
  /** The last photo from earlier in this conversation, when this message has none. */
  earlierPhoto?: string;
  ticket: Pick<Ticket, "id" | "status" | "draft" | "invoiceId" | "messages"> & Partial<Pick<Ticket, "description" | "title" | "trade" | "urgency" | "slotId" | "visitOn">>;
  home: Home;
  resident: Resident;
  entries: Entry[];
  invoices: Invoice[];
};

export type AgentTurn = {
  text: Text;
  steps?: Text[];
  quickReplies: QuickReply[];
  draft: Draft | null;
  /** The invoice this conversation is about. */
  invoiceId?: string;
  /** On a sent request: the situation got worse. Agents can raise urgency, never lower it. */
  worse?: boolean;
  /** Danger the fixed rules did not catch. An agent can add an alarm, never cancel one. */
  hazard?: HazardId;
  /** What goes to the manager when the renter taps "Ask my manager". */
  question?: string;
};

export interface HomeAgent {
  by?: AnsweredBy;
  respond(input: AgentInput): AgentTurn;
}

type TopicId = "leak" | "drain" | "heating" | "power" | "lock" | "general";
const TOPICS: { id: TopicId; match: RegExp; trade: Trade; gas: boolean }[] = [
  { id: "leak", trade: "plumbing", gas: false, match: /\bleak|water.{0,30}(ceiling|plafond)|(ceiling|plafond).{0,30}water|\bdrip|\blek|druppel|water stain|puddle|plasje|\bdamp\b|\b(natte|vochtige) plek|vochtplek|plas water|\bwater\b.{0,8}\b(on|in|under|op|onder)\b.{0,6}(floor|basement|cellar|vloer|grond|kelder)/ },
  { id: "drain", trade: "plumbing", gas: false, match: /\bdrain|clog|\bblock(ed|age)|verstop|toilet|\bwc\b|afvoer|riool|sewage|sewer|backing up|(loopt|spoelt) niet (door|weg)/ },
  { id: "heating", trade: "heating", gas: true, match: /radiator|heating|boiler|hot water|verwarming|\bketel|\bcv\b|warm water|\bcold (house|home|flat|apartment)|thermosta|\bno heat\b|\b(is|it'?s) (\w+ )?freezing\b|\bcold (in here|inside)|\bin de kou\b|koud (in|binnen)\b|(house|home|flat|apartment|huis|woning|kamer) is (\w+ )?(cold|koud|ijskoud)|\b(shower|water|tap|douche|kraan)\b.{0,25}\b(cold|koud|lauw|lukewarm)\b|water.{0,20}(not|n'?t|niet) .{0,8}warm/ },
  // After heating, so that a boiler without pressure stays a heating problem.
  { id: "drain", trade: "plumbing", gas: false, match: /pressure|waterdruk|geen druk|\bno water\b|geen water\b|\btaps?\b|shower ?head|douchekop|faucet|\bkraan|\bbath(tub)?\b|\bsink\b|wasbak|wastafel|gootsteen|stortbak|cistern/ },
  { id: "power", trade: "electrical", gas: false, match: /\bpower\b|socket|outlet|lights? (is|are|does|do|won|not|flicker)|flicker|\bstroom(storing|uitval)?\b|stopcontact|\blamp|electricity|elektriciteit|\blights?\b.{0,30}(work|broken|out\b)|\blicht\b.{0,30}(doet|werkt|kapot|stuk|flikker)|(smoke|fire) (alarm|detector)|rookmelder|doorbell|deurbel|\bbell\b.{0,15}(ring|work|broken)|intercom|\bfuses?\b|zekering|\bstoppen\b|aardlek|light ?switch|lichtknop|schakelaar|\bbel (doet|werkt|is)\b/ },
  { id: "lock", trade: "locks", gas: false, match: /\block|\bkey|\bdoors?\b(?! (het|de|een|mijn)\b)|\bslot|sleutel|\bdeur|buitengesloten|\bsta buiten\b|can'?t get (in|into|inside)\b|(kan|kom).{0,20}niet in\b|mailbox|brievenbus/ },
  { id: "general", trade: "general", gas: false, match: /broken|crack|\bmou?ld|schimmel|window|\bram(en)?\b|\braam|\btocht|draught|drafty|\bfence|schutting|herrie|\btile|\btegel|cupboard|handle|kapot|\bstuk\b|repair|\bfix\b|(doesn'?t|does not|won'?t|will not|not) (work|start|close|open)|(doet|doen) het niet|werkt niet|\b(mice|mouse|rats?|cockroach(es)?|muis|muizen|ratten|kakkerlak(ken)?|ongedierte|wasps?|wespen\w*|ants|mieren|bed ?bugs?|bedwants(en)?|houtworm|silverfish|zilvervis\w*|insects?|insecten|bees|bijen|pigeons?|duiven)\b|\bholes? in|\bgat in|(fell|falling|come|came) off|gevallen|\bstuck\b|\bklemt\b|\bfloor|vloer|peeling|bladdert|stopped working|\bis dead\b|\bdamp|\bvocht|stairs|\btrap\b|\bbarst|shutters?|rolluik|\b(horrible|strange|weird|loud|raar|vreemd|hard) (sound|noise|geluid)|(gaat|gaan) niet (meer )?(open|dicht|aan|uit|omhoog|omlaag)|\bloose\b|\blos\b|railing|leuning|\blift\b|elevator|damaged|beschadigd|\bscheur|\bstink|\bstank\b|smells/ },
];

/** Questions only a person can answer. The agent says so and offers to pass them on. */
const OFFICE = /\b(dogs?|cats?|pets?|huisdier\w*|hond|kat|sublet\w*|onderhu\w*|roommate|huisgeno\w*|(can|may|to) (i |we )?paint|schilderen|verven|drill\w*|boren|park|parking|parkeren|parkeer\w*|garbage|trash|rubbish|vuilnis|afval|complain\w*|klacht|human|real person|medewerker|colleague|neighbou?rs?|buren|buurman|buurvrouw|noise|noisy|loud|\w*overlast|landlord|verhuurder|manager|beheerder)\b|\b(talk|speak) (to|with)\b|\bspreken\b|call me|\bbel (mij|me)\b|(copy|kopie) (of|van)|on the lease|huurcontract/;
/** About money, but not about what is on an invoice. */
const MONEY = /already paid|(al|heb) betaald|pay (it )?later|later betalen|termijnen|instal?ments?|payment plan|betalingsregeling|(can'?t|cannot|can not|unable to) (pay|afford)|kan.{0,40}niet.{0,10}betalen|deposit|\bborg\b|waarborg|refund|geld terug|afrekening|service charges?/;
const INVOICE = /invoice|\brent\b|\bbill\b|payment|service cost|factuur|\bhuur\b|servicekosten|betaling/;
const SEND_SOMEONE = /send someone|stuur iemand|didn'?t help|hielp niet/;
const WORSE = /worse|getting bad|urgent|more water|erger|dringend|spoed/;

const ESTIMATE: Record<Trade, [number, number]> = { plumbing: [90, 180], heating: [95, 220], electrical: [85, 190], locks: [75, 170], general: [60, 150] };
/** So the scripted agent can take over a request that a model started. */
export const topicFor = (trade: Trade): string => TOPICS.find((x) => x.trade === trade)!.id;
export const estimateFor = (trade: Trade) => ESTIMATE[trade];

const sentence = (t: string) => t.trim().replace(/\s+/g, " ").slice(0, 400);
const isQuestion = (t: string) => /\?\s*$/.test(t);
const plain = (t: Text) => (typeof t === "string" ? t : t.k);

const ROOM_WORDS: Record<string, RegExp> = {
  "room.kitchen": /kitchen|keuken/,
  "room.bathroom": /bathroom|badkamer|shower|douche|toilet|\bwc\b/,
  "room.living": /living|woonkamer/,
  "room.bedroom": /bedroom|slaapkamer/,
  "room.hallway": /hall|\bgang\b|\bhal\b/,
};
export function findRoom(text: string, home: Home) {
  const t = fold(text);
  return home.rooms.find((r) => ROOM_WORDS[plain(r.name)]?.test(t) || t.includes(fold(plain(r.name))));
}

/** Not everything is broken in one room. */
const ELSEWHERE = /balcon|balkon|garden|\btuin|stair|\btrap(pen|penhuis)?\b|attic|zolder|basement|cellar|kelder|garage|storage|berging|roof|\bdak\b|outside|\bbuiten\b|whole (house|home|flat|apartment)|hele (huis|woning)|everywhere|\boveral\b|every room|all rooms|elke kamer|alle kamers|\blift\b|elevator|front door|voordeur|mailbox|brievenbus/;
export const SOMEWHERE_ELSE = "room.elsewhere";

const roomReplies = (home: Home): QuickReply[] => [...home.rooms.map((r) => r.name), { k: SOMEWHERE_ELSE }];

function severity(draft: RepairDraft): AgentTurn {
  const topic = draft.topic as TopicId;
  return { text: { k: `topic.${topic}.ask` }, quickReplies: [{ k: `topic.${topic}.bad` }, { k: `topic.${topic}.fine` }], draft: { ...draft, severityAsked: true } };
}
const askedAgain = (messages: Ticket["messages"]) => messages.some((m) => typeof m.text === "object" && m.text.k === "agent.askSeverityAgain");

function nextQuestion(draft: RepairDraft, home: Home): AgentTurn {
  if (!draft.roomId && !draft.elsewhere) return { text: { k: "agent.askRoom" }, quickReplies: roomReplies(home), draft };
  if (!draft.severityAsked) return severity(draft);
  return { text: { k: draft.urgency === "urgent" ? "agent.readyUrgent" : "agent.ready" }, quickReplies: [], draft: { ...draft, ready: true } };
}

/** Explains an invoice from its lines, and what changed since the month before. */
export function explainInvoice(invoice: Invoice, invoices: Invoice[], residentId: string): AgentTurn {
  const previous = invoices
    .filter((i) => i.residentId === residentId && i.month < invoice.month)
    .sort((a, b) => b.month.localeCompare(a.month))[0];
  const steps: Text[] = invoice.lines.map((l) => ({ k: "agent.invoiceLine", p: { label: l.label, amount: money(l.cents) } }));
  if (previous) {
    const diff = invoiceTotal(invoice) - invoiceTotal(previous);
    if (diff) steps.push({ k: diff > 0 ? "agent.invoiceMore" : "agent.invoiceLess", p: { amount: money(Math.abs(diff)) } });
  }
  return {
    text: { k: "agent.invoice", p: { id: invoice.id, amount: money(invoiceTotal(invoice)), due: `#date:${invoice.due}` } },
    steps,
    quickReplies: invoice.status === "open" ? [{ k: "reply.wrongInvoice" }, { k: "reply.solved" }] : [{ k: "reply.solved" }],
    draft: null,
    invoiceId: invoice.id,
  };
}
/** Amounts and dates are marked, and formatted in the reader's language when shown. */
export const money = (cents: number) => `#eur:${cents}`;

const greeting = /^(hi|hello|hey|hallo|hoi|good (morning|afternoon|evening)|goedemorgen|goedemiddag|goedenavond)\b.{0,12}$/;
const thanks = /^(thanks|thank you|thx|dank (je|u)|dankjewel|dankuwel|bedankt|ok|oke|okay|bye|goodbye|doei|tot ziens|great|super|top|perfect)\b.{0,20}$/;
const bare = (text: string) => fold(text).trim().replace(/[!.?]+$/, "");
/** Hello and thank you say nothing about what someone needs. */
export const isSmallTalk = (text: Text) => typeof text === "string" && (greeting.test(bare(text)) || thanks.test(bare(text)));

export const scriptedAgent: HomeAgent = {
  respond({ text, choice, ticket, home, resident, entries, invoices }): AgentTurn {
    const t = fold(text).replace(/[\u2018\u2019]/g, "'");
    const { draft } = ticket;

    // The request is already with the manager: pass messages on, watch for escalation.
    if (ticket.status !== "intake")
      return { text: { k: WORSE.test(t) ? "agent.addedWorse" : "agent.added", p: { id: ticket.id } }, quickReplies: [], draft: null, worse: WORSE.test(t) };

    // Thanks, or a hello, does not throw away a request that only has to be sent.
    if (draft?.ready && isSmallTalk(text))
      return { text: { k: draft.kind === "dispute" ? "agent.disputeReady" : draft.urgency === "urgent" ? "agent.readyUrgent" : "agent.ready" }, quickReplies: [], draft };

    if (draft?.kind === "dispute" && !draft.ready) {
      // A model may have collected the reason already: add to it, never replace it.
      const extra = isSmallTalk(text) || isQuestion(text) ? "" : sentence(text);
      const reason = draft.reason ? [draft.reason, extra].filter(Boolean).join(". ").slice(0, 400) : sentence(text);
      return { text: { k: "agent.disputeReady" }, quickReplies: [], draft: { ...draft, reason, ready: true } };
    }

    if (draft?.kind === "repair" && !draft.ready) {
      const next: RepairDraft = { ...draft };
      if (!next.roomId && !next.elsewhere) {
        const room = home.rooms.find((r) => plain(r.name) === choice) ?? findRoom(text, home);
        const last = ticket.messages.at(-1)?.text;
        // Asked twice is enough: what they said goes along, and a person reads it.
        const enough = choice === SOMEWHERE_ELSE || ELSEWHERE.test(t) || (typeof last === "object" && last.k === "agent.askRoomAgain");
        if (!room && !enough) return { text: { k: "agent.askRoomAgain" }, quickReplies: roomReplies(home), draft };
        if (room) next.roomId = room.id;
        else Object.assign(next, { elsewhere: true, ...(choice !== SOMEWHERE_ELSE && { description: `${next.description}. ${sentence(text)}` }) });
      } else if (!next.severityAsked) {
        // A model collected this and stopped answering. Keep what the renter adds, and ask how bad it is.
        if (!isQuestion(text) && !isSmallTalk(text)) next.description = `${next.description}. ${sentence(text)}`;
      } else if (!choice && isQuestion(text) && !askedAgain(ticket.messages)) {
        // A question is not an answer. Ask once more; after that, unclear counts as serious.
        return { ...severity(next), text: { k: "agent.askSeverityAgain" } };
      } else {
        // An unclear answer counts as serious: a manager can always lower it.
        const fine = choice === `topic.${next.topic}.fine`;
        // What the model already called urgent stays urgent: a manager can lower it.
        if (!fine || next.urgency !== "urgent") next.why = { k: fine ? "whyUrgency.fine" : "whyUrgency.bad", p: { said: sentence(text) } };
        if (!fine) next.urgency = "urgent";
        next.description = `${next.description}. ${sentence(text)}`;
      }
      return nextQuestion(next, home);
    }

    const invoice = invoices.find((i) => i.id === ticket.invoiceId);
    if (invoice && (choice === "reply.wrongInvoice" || /wrong|incorrect|klopt niet|fout|yanlis|hatali/.test(t)) && invoice.status === "open")
      return { text: { k: "agent.askDispute" }, quickReplies: [], draft: { kind: "dispute", invoiceId: invoice.id, reason: "", ready: false }, invoiceId: invoice.id };
    if (invoice) return explainInvoice(invoice, invoices, resident.id);

    if (thanks.test(bare(text))) return { text: { k: "agent.welcome" }, quickReplies: [{ k: "reply.solved" }, { k: "reply.broken" }, { k: "reply.invoice" }], draft: null };
    if (greeting.test(bare(text))) return { text: { k: "agent.hello", p: { name: resident.name.split(" ")[0] } }, quickReplies: STARTERS, draft: null };

    const wantsPerson = choice === "reply.sendSomeone" || SEND_SOMEONE.test(t);
    // What the office wrote about its own homes comes before anything general.
    const entry = wantsPerson ? undefined : entries.find((e) => e.keywords.some((w) => w && t.includes(fold(w))));
    if (entry) return { text: entry.answer, quickReplies: [{ k: "reply.solved" }, { k: "reply.sendSomeone" }], draft: null };

    const forOffice: AgentTurn = { text: { k: "agent.forOffice" }, quickReplies: [{ k: "reply.toManager" }, { k: "reply.broken" }], draft: null };
    const topic = TOPICS.find((x) => x.match.test(t)) ?? (wantsPerson ? TOPICS.at(-1)! : undefined);
    if (MONEY.test(t) && !topic) return forOffice;
    if (INVOICE.test(t)) {
      const mine = invoices.filter((i) => i.residentId === resident.id).sort((a, b) => b.month.localeCompare(a.month));
      if (mine[0]) return explainInvoice(mine[0], invoices, resident.id);
    }

    if (!wantsPerson && OFFICE.test(t) && (!topic || (topic.id === "general" && !/broken|kapot|\bstuk\b|machine|fridge|koelkast|washer|dryer|droger|\bfan\b/.test(t)))) return forOffice;
    if (topic)
      return nextQuestion(
        {
          kind: "repair",
          topic: topic.id,
          title: { k: `topic.${topic.id}` },
          // After "Something is broken", what they typed before it says what.
          description: sentence((choice === "reply.broken" && typeof ticket.description === "string" && !isSmallTalk(ticket.description) && ticket.description) || text).replace(/[.!?]+$/, ""),
          trade: topic.trade,
          urgency: "routine",
          why: { k: "whyUrgency.unknown" },
          needsGasCertificate: topic.gas,
          roomId: findRoom(text, home)?.id,
          ...(!findRoom(text, home) && ELSEWHERE.test(t) && { elsewhere: true }),
          ready: false,
        },
        home,
      );

    // No list of words knows every danger, so whoever is not understood can always raise the alarm.
    return { text: { k: "agent.unsure" }, quickReplies: [{ k: "reply.toManager" }, { k: "reply.broken" }, { k: "reply.danger" }, { k: "reply.invoice" }], draft: null };
  },
};

export const STARTERS: QuickReply[] = [{ k: "starter.leak" }, { k: "starter.heating" }, { k: "starter.fuse" }, { k: "starter.gas" }];
