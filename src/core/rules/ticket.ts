import { find, refuse } from "../kit";
import { NOW } from "../text";
import type { Message, State, Text, Ticket, TicketEvent, TicketStatus } from "../types";
import type { Key } from "@/i18n/catalog";
import type { Tools } from "./tools";

export const VISIT = { contractorId: undefined, slotId: undefined, visitOn: undefined };

/** The steps that every change to a ticket is made of. */
export function ticketTools(state: State, { actor, now, nextId, done }: Tools) {
  const message = (m: Omit<Message, "id" | "at">): Message => ({ id: nextId(), at: now, ...m });
  const event = (by: TicketEvent["by"], text: Text): TicketEvent => ({ at: now, by, text });

  /** Every ticket change goes through here: patch, optional messages, optional history line. */
  function change(t: Ticket, patch: Partial<Ticket>, events: TicketEvent[] = [], messages: Omit<Message, "id" | "at">[] = []): Ticket {
    return { ...t, ...patch, messages: [...t.messages, ...messages.map(message)], events: [...t.events, ...events], updatedAt: now };
  }
  const withTicket = (t: Ticket, patch: Partial<State> = {}) => {
    const tickets = patch.tickets ?? state.tickets;
    return done({ ...patch, tickets: tickets.some((x) => x.id === t.id) ? tickets.map((x) => (x.id === t.id ? t : x)) : [t, ...tickets] });
  };
  const update = (k: Key, p?: Record<string, Text | number>): Omit<Message, "id" | "at"> => ({ from: "agent", tone: "update", text: { k, p } });

  /** The visit is over or off: its time is free again. */
  const release = (t: Ticket) =>
    state.contractors.map((c) => (c.id === t.contractorId && t.slotId && t.slotId !== NOW.id && !c.freeSlots.includes(t.slotId) ? { ...c, freeSlots: [...c.freeSlots, t.slotId] } : c));

  /** One verified outcome per visit. A repair that came back no longer counts as a first-time fix. */
  const outcome = (t: Ticket, solved: boolean, rating?: number) =>
    state.contractors.map((c) =>
      c.id !== t.contractorId ? c : {
        ...c, visits: c.visits + 1, firstTimeFixes: c.firstTimeFixes + (solved && t.reopened === 0 ? 1 : 0),
        ratingSum: c.ratingSum + (rating ?? 0), ratingCount: c.ratingCount + (rating ? 1 : 0),
      },
    );
  /** The repair waits for the office again, without a contractor. */
  const backToOffice = (t: Ticket): Partial<Ticket> => ({ status: "awaiting_approval", ...VISIT, completionNote: undefined, rating: undefined, reopened: t.reopened + 1 });

  function ticketIn(id: string, allowed: TicketStatus[]): Ticket {
    const t = find(state.tickets, id);
    return allowed.includes(t.status) ? t : refuse("error.status");
  }

  const ticketNo = (offset = 0) => `T-${Math.max(100, ...state.tickets.map((t) => Number(t.id.slice(2)) || 0)) + 1 + offset}`;

  function blankTicket(offset = 0): Ticket {
    const me = find(state.residents, actor.id);
    return {
      id: ticketNo(offset), residentId: me.id, homeId: me.homeId, title: { k: "ticket.newTitle" }, description: "",
      urgency: "routine", needsGasCertificate: false, status: "intake", acknowledged: true, human: false, declinedBy: [], reopened: 0,
      messages: [], quickReplies: [], draft: null, events: [], createdAt: now, updatedAt: now,
    };
  }

  return { event, change, withTicket, update, release, outcome, backToOffice, ticketIn, ticketNo, blankTicket };
}
