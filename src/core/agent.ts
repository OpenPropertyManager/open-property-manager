import { fold, invoiceTotal } from "./text";
import type { HazardId } from "./safety";
import type { Draft, Entry, Home, Invoice, QuickReply, RepairDraft, Resident, Text, Ticket, Trade } from "./types";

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
  ticket: Pick<Ticket, "id" | "status" | "draft" | "invoiceId" | "messages">;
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
};

export interface HomeAgent {
  respond(input: AgentInput): AgentTurn;
}

type TopicId = "leak" | "drain" | "heating" | "power" | "lock" | "general";
const TOPICS: { id: TopicId; match: RegExp; trade: Trade; gas: boolean }[] = [
  { id: "leak", trade: "plumbing", gas: false, match: /\bleak|water.{0,30}(ceiling|plafond)|(ceiling|plafond).{0,30}water|\bdrip|\blek|druppel|water stain/ },
  { id: "drain", trade: "plumbing", gas: false, match: /\bdrain|clog|\bblock(ed|age)|verstop|toilet|\bwc\b|afvoer/ },
  { id: "heating", trade: "heating", gas: true, match: /radiator|heating|boiler|hot water|verwarming|\bketel|\bcv\b|warm water|\bcold (house|home|flat|apartment)/ },
  // After heating, so that a boiler without pressure stays a heating problem.
  { id: "drain", trade: "plumbing", gas: false, match: /pressure|waterdruk|geen druk|\bno water\b|geen water\b/ },
  { id: "power", trade: "electrical", gas: false, match: /\bpower\b|socket|outlet|lights? (is|are|does|do|won|not|flicker)|flicker|\bstroom(storing|uitval)?\b|stopcontact|\blamp|electricity|elektriciteit|\blights?\b.{0,30}(work|broken|out\b)|\blicht\b.{0,30}(doet|werkt|kapot|stuk|flikker)|(smoke|fire) (alarm|detector)|rookmelder|doorbell|deurbel|\bbel (doet|werkt|is)\b/ },
  { id: "lock", trade: "locks", gas: false, match: /\block|\bkey|\bdoor|\bslot|sleutel|\bdeur/ },
  { id: "general", trade: "general", gas: false, match: /broken|crack|\bmou?ld|schimmel|window|\braam|\btile|\btegel|cupboard|handle|kapot|\bstuk\b|repair|\bfix\b|(doesn'?t|does not|won'?t|will not|not) (work|start|close|open)|(doet|doen) het niet|werkt niet|\b(mice|mouse|rats?|cockroach(es)?|muis|muizen|ratten|kakkerlak(ken)?|ongedierte)\b/ },
];

const INVOICE = /invoice|\brent\b|\bbill\b|payment|service cost|factuur|\bhuur\b|servicekosten|betaling/;
const SEND_SOMEONE = /send someone|stuur iemand|didn'?t help|hielp niet/;
const WORSE = /worse|getting bad|urgent|more water|erger|dringend|spoed/;

const ESTIMATE: Record<Trade, [number, number]> = { plumbing: [90, 180], heating: [95, 220], electrical: [85, 190], locks: [75, 170], general: [60, 150] };
export const estimateFor = (trade: Trade) => ESTIMATE[trade];

const sentence = (t: string) => t.trim().replace(/\s+/g, " ").slice(0, 400);
const plain = (t: Text) => (typeof t === "string" ? t : t.k);

const ROOM_WORDS: Record<string, RegExp> = {
  "room.kitchen": /kitchen|keuken/,
  "room.bathroom": /bathroom|badkamer|shower|douche/,
  "room.living": /living|woonkamer/,
  "room.bedroom": /bedroom|slaapkamer/,
  "room.hallway": /hall|\bgang\b|\bhal\b/,
};
export function findRoom(text: string, home: Home) {
  const t = fold(text);
  return home.rooms.find((r) => ROOM_WORDS[plain(r.name)]?.test(t) || t.includes(fold(plain(r.name))));
}

const roomReplies = (home: Home): QuickReply[] => home.rooms.map((r) => r.name);

function nextQuestion(draft: RepairDraft, home: Home): AgentTurn {
  const topic = draft.topic as TopicId;
  if (!draft.roomId) return { text: { k: "agent.askRoom" }, quickReplies: roomReplies(home), draft };
  if (!draft.severityAsked)
    return { text: { k: `topic.${topic}.ask` }, quickReplies: [{ k: `topic.${topic}.bad` }, { k: `topic.${topic}.fine` }], draft: { ...draft, severityAsked: true } };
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

const greeting = /^(hi|hello|hey|hallo|hoi|goedemorgen|goedemiddag)\b.{0,12}$/;

export const scriptedAgent: HomeAgent = {
  respond({ text, choice, ticket, home, resident, entries, invoices }): AgentTurn {
    const t = fold(text);
    const { draft } = ticket;

    // The request is already with the manager: pass messages on, watch for escalation.
    if (ticket.status !== "intake")
      return { text: { k: WORSE.test(t) ? "agent.addedWorse" : "agent.added", p: { id: ticket.id } }, quickReplies: [], draft: null, worse: WORSE.test(t) };

    if (draft?.kind === "dispute" && !draft.ready)
      return { text: { k: "agent.disputeReady" }, quickReplies: [], draft: { ...draft, reason: sentence(text), ready: true } };

    if (draft?.kind === "repair" && !draft.ready) {
      const next: RepairDraft = { ...draft };
      if (!next.roomId) {
        const room = home.rooms.find((r) => plain(r.name) === choice) ?? findRoom(text, home);
        if (!room) return { text: { k: "agent.askRoomAgain" }, quickReplies: roomReplies(home), draft };
        next.roomId = room.id;
      } else if (next.severityAsked) {
        // An unclear answer counts as serious: a manager can always lower it.
        const fine = choice === `topic.${next.topic}.fine`;
        next.urgency = fine ? "routine" : "urgent";
        next.why = { k: fine ? "whyUrgency.fine" : "whyUrgency.bad", p: { said: sentence(text) } };
        next.description = `${next.description}. ${sentence(text)}`;
      }
      return nextQuestion(next, home);
    }

    const invoice = invoices.find((i) => i.id === ticket.invoiceId);
    if (invoice && (choice === "reply.wrongInvoice" || /wrong|incorrect|klopt niet|fout|yanlis|hatali/.test(t)) && invoice.status === "open")
      return { text: { k: "agent.askDispute" }, quickReplies: [], draft: { kind: "dispute", invoiceId: invoice.id, reason: "", ready: false }, invoiceId: invoice.id };
    if (invoice) return explainInvoice(invoice, invoices, resident.id);

    if (greeting.test(t.replace(/[!.?]+$/, ""))) return { text: { k: "agent.hello", p: { name: resident.name.split(" ")[0] } }, quickReplies: STARTERS, draft: null };

    if (INVOICE.test(t)) {
      const mine = invoices.filter((i) => i.residentId === resident.id).sort((a, b) => b.month.localeCompare(a.month));
      if (mine[0]) return explainInvoice(mine[0], invoices, resident.id);
    }

    const wantsPerson = choice === "reply.sendSomeone" || SEND_SOMEONE.test(t);
    const entry = wantsPerson ? undefined : entries.find((e) => e.keywords.some((w) => w && t.includes(fold(w))));
    if (entry) return { text: entry.answer, quickReplies: [{ k: "reply.solved" }, { k: "reply.sendSomeone" }], draft: null };

    const topic = TOPICS.find((x) => x.match.test(t)) ?? (wantsPerson ? TOPICS.at(-1)! : undefined);
    if (topic)
      return nextQuestion(
        {
          kind: "repair",
          topic: topic.id,
          title: { k: `topic.${topic.id}` },
          description: sentence(text).replace(/[.!?]+$/, ""),
          trade: topic.trade,
          urgency: "routine",
          why: { k: "whyUrgency.unknown" },
          needsGasCertificate: topic.gas,
          roomId: findRoom(text, home)?.id,
          ready: false,
        },
        home,
      );

    return { text: { k: "agent.unsure" }, quickReplies: [{ k: "reply.toManager" }, { k: "reply.broken" }, { k: "reply.invoice" }], draft: null };
  },
};

export const STARTERS: QuickReply[] = [{ k: "starter.leak" }, { k: "starter.heating" }, { k: "starter.fuse" }, { k: "starter.gas" }];
