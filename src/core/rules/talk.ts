import { estimateFor, isSmallTalk, scriptedAgent, STARTERS } from "../agent";
import { clip, find, image, MAX_PHOTO, need, refuse, replace } from "../kit";
import { invoicesOf } from "../rent";
import { detectHazard, detectHazardIn, hazardOf, type Hazard } from "../safety";
import type { Command, Message, State, Text, Ticket } from "../types";
import { ticketTools } from "./ticket";
import type { Tools } from "./tools";

/** The conversation of a renter with the agent, up to the request that goes to the office. */

const TALK = ["ticket.start", "ticket.say", "ticket.discard", "ticket.submit", "request.send"] as const;
export type TalkCommand = Extract<Command, { type: (typeof TALK)[number] }>;
export const isTalk = (c: Command): c is TalkCommand => (TALK as readonly string[]).includes(c.type);

export function applyTalk(state: State, command: TalkCommand, tools: Tools): State {
  const { actor, now, nextId, done } = tools;
  const { event, change, withTicket, update, outcome, backToOffice, ticketIn, blankTicket } = ticketTools(state, tools);

  const alarm = (h: Hazard, description: Text): Partial<Ticket> => ({
    title: h.title, description, trade: h.trade, urgency: "emergency", why: { k: "whyUrgency.rule" }, needsGasCertificate: h.gas, estimate: [120, 350],
    status: "awaiting_approval", acknowledged: false, draft: null, quickReplies: [],
  });

  function say(t: Ticket, said: { text: string; choice?: string; photo?: string }): State {
    const text = clip(said.text, 1000) || (said.photo ? "📷" : refuse("error.required"));
    const photo = said.photo ? image(said.photo, MAX_PHOTO) : undefined;
    const from: Omit<Message, "id" | "at"> = { from: "tenant", text, ...(photo && { photo }) };

    const alarmed = (hazard: Hazard, all = text) => {
      const safety = (id: string): Omit<Message, "id" | "at"> => ({
        from: "agent", tone: "danger", text: { k: "agent.danger", p: { message: hazard.message, id } }, steps: hazard.steps,
      });
      const alerted = [event("system", { k: "event.rule" })];
      // The button says that it is dangerous, the words before it say what is.
      const what: Text = (said.choice === "reply.danger" && t.description) || clip(all, 1000);
      if (t.status === "intake") return withTicket(change(t, alarm(hazard, what), alerted, [from, safety(t.id)]));
      // This conversation is about something else: open a separate emergency, once.
      const open = state.tickets.find((x) => x.residentId === actor.id && x.urgency === "emergency" && x.status !== "closed" && JSON.stringify(x.title) === JSON.stringify(hazard.title));
      const id = open?.id ?? blankTicket().id;
      const here = change(t, {}, [], [from, safety(id)]);
      const tickets = state.tickets.map((x) => (x.id === t.id ? here : x));
      // The same danger again: whoever took it over has to look again, also when the visit seemed done.
      if (open?.acknowledged) {
        const back = open.status === "awaiting_tenant";
        return done({ tickets: tickets.map((x) => (x.id === open.id ? change(x, { ...(back && backToOffice(x)), acknowledged: false }, [event("system", { k: "event.again" })]) : x)), ...(back && { contractors: outcome(open, false) }) });
      }
      if (open) return done({ tickets });
      return done({ tickets: [change(blankTicket(), alarm(hazard, what), alerted, [from, safety(id)]), ...tickets] });
    };
    const danger = detectHazardIn(t.messages, text, now);
    if (danger) return alarmed(danger.hazard, danger.said);

    if (said.choice === "reply.solved")
      return withTicket(change(t, { status: "closed", quickReplies: [], draft: null }, [event("tenant", { k: "event.answered" })], [from, update("agent.answered")]));
    if (t.human) return withTicket(change(t, { quickReplies: [] }, [], [from]));
    // A question the agent cannot answer goes to a person, with what the renter asked first.
    if (said.choice === "reply.toManager" && t.status === "intake")
      return withTicket(change(t, { status: "awaiting_approval", human: true, description: t.description || text, title: { k: "ticket.questionTitle" }, draft: null, quickReplies: [] }, [event("tenant", { k: "event.sent" })], [from, update("agent.questionSent", { id: t.id })]));

    const agent = tools.agent ?? scriptedAgent;
    const turn = agent.respond({
      text, choice: said.choice, photo, ticket: t, entries: state.entries,
      home: find(state.homes, t.homeId), resident: find(state.residents, t.residentId),
      invoices: invoicesOf(state, t.residentId),
    });
    if (turn.hazard) return alarmed(hazardOf(turn.hazard));
    // The question that goes to the office is the one the agent had no answer to, not the hello before it.
    const unanswered = !said.choice && typeof turn.text !== "string" && ["agent.unsure", "agent.forOffice"].includes(turn.text.k);
    const asked = turn.question ? turn.question : t.description && !isSmallTalk(t.description) && !unanswered ? t.description : text;
    const raise = turn.worse && t.urgency === "routine";
    const title: Text = turn.draft?.kind === "repair" ? turn.draft.title : turn.invoiceId ? { k: "ticket.invoiceTitle", p: { id: turn.invoiceId } } : t.description ? t.title : { k: "ticket.questionTitle" };
    return withTicket(
      change(
        t,
        {
          // A slow answer can arrive after the request was sent.
          quickReplies: t.status === "intake" ? turn.quickReplies : [],
          draft: t.status === "intake" ? turn.draft : null,
          ...(t.status === "intake" && { title, description: asked, invoiceId: turn.invoiceId ?? t.invoiceId }),
          ...(raise && { urgency: "urgent" as const, why: { k: "whyUrgency.worse" as const } }),
        },
        raise ? [event("agent", { k: "event.raised" })] : [],
        [from, { from: "agent", text: turn.text, ...(turn.steps && { steps: turn.steps }), ...(agent.by && { by: agent.by }) }],
      ),
    );
  }

  switch (command.type) {
    case "ticket.start":
      return say({ ...blankTicket(), invoiceId: command.invoiceId }, command);
    case "ticket.say":
      return say(ticketIn(command.ticketId, ["intake", "awaiting_approval", "offered", "accepted", "awaiting_tenant"]), command);
    case "ticket.discard": {
      const t = ticketIn(command.ticketId, ["intake"]);
      return withTicket(change(t, { draft: null, quickReplies: STARTERS, description: "", ...(!t.invoiceId && { title: { k: "ticket.newTitle" } }) }, [], [{ from: "agent", text: { k: "agent.startOver" } }]));
    }
    case "ticket.submit": {
      const t = ticketIn(command.ticketId, ["intake"]);
      const d = t.draft;
      if (!d?.ready) return refuse("error.notReady");
      if (d.kind === "dispute") {
        const invoice = find(state.invoices, d.invoiceId);
        if (invoice.status !== "open" || !invoicesOf(state, actor.id).includes(invoice)) return refuse("error.status");
        return withTicket(
          change(t, { status: "awaiting_approval", description: d.reason, invoiceId: invoice.id, title: { k: "ticket.disputeTitle", p: { id: invoice.id } }, draft: null, quickReplies: [] },
            [event("tenant", { k: "event.disputed" })], [update("agent.disputeSent", { id: invoice.id })]),
          { invoices: replace(state.invoices, invoice.id, { status: "disputed", dispute: { reason: d.reason, at: now } }) },
        );
      }
      if (!d.roomId && !d.elsewhere) return refuse("error.notReady");
      return withTicket(
        change(
          t,
          {
            title: d.title, description: d.description, roomId: d.roomId, trade: d.trade, urgency: d.urgency, why: d.why, needsGasCertificate: d.needsGasCertificate,
            estimate: estimateFor(d.trade), status: "awaiting_approval", draft: null, quickReplies: [], invoiceId: undefined,
          },
          [event("tenant", { k: "event.sent" })],
          [update("agent.sent", { id: t.id })],
        ),
      );
    }

    case "request.send": {
      // A danger is never left in a list of questions. Someone who moved out has no home here to make safe.
      if (detectHazard(command.message) && find(state.residents, actor.id).status === "active") return say(blankTicket(), { text: command.message });
      return done({ requests: [{ id: `q${nextId()}`, residentId: actor.id, message: need(command.message, 1000), at: now, resolved: false }, ...state.requests] });
    }
  }
}
