import { estimateFor } from "../agent";
import { bookableSlots, rankContractors, visitsOf } from "../dispatch";
import { clip, find, need, refuse, replace } from "../kit";
import { file } from "../papers";
import { nextVisit, NOW, SLOTS, slotText } from "../text";
import type { Attachment, State, Ticket } from "../types";
import type { TalkCommand } from "./talk";
import { ticketTools, VISIT } from "./ticket";
import { isAbout, type CommandAbout, type Tools } from "./tools";

/** A repair after it was sent: the office, the contractor, the visit and the result. */

const MAX_TICKET_FILES = 12;

/** The renter's side of a ticket is in talk.ts. */
type RepairCommand = Exclude<CommandAbout<"ticket" | "job" | "slots">, TalkCommand>;
export const isRepair = isAbout("ticket", "job", "slots");

export function applyRepair(state: State, command: RepairCommand, tools: Tools): State {
  const { actor, now, zone, nextId, done } = tools;
  const { event, change, withTicket, update, release, outcome, backToOffice, ticketIn, ticketNo } = ticketTools(state, tools);

  switch (command.type) {
    // The renter says if it is solved. A manager can do it when nobody lives there or the renter stays silent.
    case "ticket.confirm":
    case "ticket.verify": {
      const t = ticketIn(command.ticketId, ["awaiting_tenant"]);
      const by = command.type === "ticket.verify" ? "tenant" : "manager";
      const rating = command.type === "ticket.verify" ? command.rating : undefined;
      if (rating !== undefined && !(Number.isInteger(rating) && rating >= 1 && rating <= 5)) return refuse("error.rating");
      const contractors = outcome(t, command.solved, rating);
      if (command.solved)
        return withTicket(change(t, { status: "closed", rating }, [event(by, { k: "event.solved" })], [update("agent.closed", { id: t.id })]), { contractors });
      return withTicket(
        change(t, backToOffice(t),
          [event(by, { k: "event.reopened" })], [update("agent.reopened", { id: t.id })]),
        { contractors },
      );
    }
    case "ticket.acknowledge": {
      const t = ticketIn(command.ticketId, ["awaiting_approval", "offered", "accepted", "awaiting_tenant"]);
      if (t.acknowledged) return state;
      return withTicket(change(t, { acknowledged: true }, [event("manager", { k: "event.acknowledged" })], [update("agent.acknowledged", { id: t.id })]));
    }
    case "ticket.offer": {
      const t = ticketIn(command.ticketId, ["awaiting_approval"]);
      if (!t.trade) return refuse("error.status");
      if (!t.acknowledged) return refuse("error.acknowledge");
      // Asking someone again who said no before is up to the manager.
      const pick = rankContractors({ ...t, declinedBy: [] }, find(state.homes, t.homeId).at, state.contractors.map((c) => ({ ...c, planned: visitsOf(state, c) })), now, zone).candidates.find((c) => c.contractor.id === command.contractorId);
      if (!pick) return refuse("error.notEligible");
      return withTicket(change(t, { status: "offered", contractorId: pick.contractor.id }, [event("manager", { k: "event.offered", p: { name: pick.contractor.name } })]));
    }
    case "ticket.withdraw": {
      const t = ticketIn(command.ticketId, ["offered", "accepted"]);
      const booked = t.status === "accepted";
      return withTicket(change(t, { status: "awaiting_approval", ...VISIT }, [event("manager", { k: "event.withdrawn" })], booked ? [update("agent.visitOff", { id: t.id })] : []), booked ? { contractors: release(t) } : {});
    }
    // A renter who phones, or a home where nobody lives.
    case "ticket.log": {
      const h = find(state.homes, command.homeId);
      if (!h.rooms.some((x) => x.id === command.roomId)) return refuse("error.notFound");
      const description = need(command.description, 1000);
      const here = state.residents.filter((x) => x.homeId === h.id && x.status !== "moved_out");
      const renter = here.find((x) => x.status === "active") ?? here[0];
      const t: Ticket = {
        id: ticketNo(), residentId: renter?.id ?? "", homeId: h.id, title: { k: `trade.${command.trade}` }, description, roomId: command.roomId, trade: command.trade,
        urgency: command.urgency, why: { k: "whyUrgency.manager" }, needsGasCertificate: command.trade === "heating", estimate: estimateFor(command.trade), status: "awaiting_approval", acknowledged: true, human: false,
        declinedBy: [], reopened: 0, messages: [], quickReplies: [], draft: null, events: [event("manager", { k: "event.logged" })], createdAt: now, updatedAt: now,
      };
      return withTicket(change(t, {}, [], [{ from: "manager", text: description }]));
    }
    case "ticket.attach": {
      const t = find(state.tickets, command.ticketId);
      if ((t.files?.length ?? 0) >= MAX_TICKET_FILES) return refuse("error.tooManyFiles");
      // The office chooses. A renter's file helps whoever comes; a contractor's file, such as a quote, is for the office.
      const seenBy = actor.role === "manager" ? [...new Set(command.seenBy ?? [])] : actor.role === "tenant" ? ["contractor" as const] : [];
      const made: Attachment = { id: `a${nextId()}`, name: need(command.name, 120), file: file(command.file), at: now, from: actor, seenBy };
      return withTicket({ ...t, files: [...(t.files ?? []), made] });
    }
    case "ticket.detach": {
      const t = find(state.tickets, command.ticketId);
      const a = find(t.files ?? [], command.attachmentId);
      if (actor.role !== "manager" && (a.from.role !== actor.role || a.from.id !== actor.id)) return refuse("error.forbidden");
      return withTicket({ ...t, files: t.files!.filter((x) => x.id !== a.id) });
    }
    case "ticket.urgency": {
      const t = ticketIn(command.ticketId, ["awaiting_approval"]);
      return withTicket(change(t, { urgency: command.urgency, acknowledged: true, why: { k: "whyUrgency.manager" } }, [event("manager", { k: "event.urgency", p: { urgency: { k: `urgency.${command.urgency}` } } })]));
    }
    // What kind of work it is, when a question turns out to be a repair or the first guess was wrong.
    case "ticket.classify": {
      const t = ticketIn(command.ticketId, ["awaiting_approval"]);
      if (t.invoiceId && !t.trade) return refuse("error.status");
      if (!find(state.homes, t.homeId).rooms.some((x) => x.id === command.roomId)) return refuse("error.notFound");
      const { trade } = command;
      const asked = typeof t.title !== "string" && ["ticket.questionTitle", "ticket.newTitle"].includes(t.title.k);
      return withTicket(change(t, { trade, roomId: command.roomId, needsGasCertificate: trade === "heating", estimate: estimateFor(trade), ...(asked && { title: { k: `trade.${trade}` as const } }) }, [event("manager", { k: "event.classified", p: { trade: { k: `trade.${trade}` } } })]));
    }
    case "ticket.reopen": {
      const t = ticketIn(command.ticketId, ["closed"]);
      return withTicket(change(t, backToOffice(t), [event("manager", { k: "event.reopenedOffice" })], [update("agent.reopenedOffice", { id: t.id })]));
    }
    case "ticket.reply": {
      const t = ticketIn(command.ticketId, ["intake", "awaiting_approval", "offered", "accepted", "awaiting_tenant"]);
      return withTicket(change(t, { human: true, quickReplies: [] }, t.human ? [] : [event("manager", { k: "event.tookOver" })], [{ from: "manager", text: need(command.text, 1000) }]));
    }
    case "ticket.handback": {
      const t = find(state.tickets, command.ticketId);
      return withTicket(change(t, { human: false }, [event("manager", { k: "event.handedBack" })]));
    }
    case "ticket.close": {
      const t = ticketIn(command.ticketId, ["intake", "awaiting_approval", "offered", "accepted", "awaiting_tenant"]);
      const reason = need(command.reason, 280);
      const contractors = t.status === "accepted" ? release(t) : state.contractors;
      return withTicket(change(t, { status: "closed", draft: null, quickReplies: [] }, [event("manager", { k: "event.closed", p: { reason } })], [update("agent.closedByManager", { id: t.id, reason })]), { contractors });
    }

    // Weekly availability. A booked time stays taken until that job is finished.
    case "slots.save": {
      const booked = state.tickets.filter((t) => t.contractorId === actor.id && t.status === "accepted").map((t) => t.slotId);
      const freeSlots = SLOTS.map((s) => s.id).filter((id) => command.slots.includes(id) && !booked.includes(id));
      return done({ contractors: replace(state.contractors, actor.id, { freeSlots }) });
    }

    case "job.decline": {
      const t = ticketIn(command.ticketId, ["offered"]);
      return withTicket(change(t, { status: "awaiting_approval", contractorId: undefined, declinedBy: [...t.declinedBy, t.contractorId!] }, [event(actor.role, { k: "event.declined" })]));
    }
    case "job.accept": {
      const t = ticketIn(command.ticketId, ["offered"]);
      const contractor = find(state.contractors, t.contractorId!);
      if (!bookableSlots(t, contractor).some((s) => s.id === command.slotId)) return refuse("error.slot");
      const contractors = replace(state.contractors, contractor.id, { freeSlots: contractor.freeSlots.filter((s) => s !== command.slotId) });
      const visitOn = nextVisit(command.slotId, now, zone);
      const when = slotText(command.slotId, visitOn);
      return withTicket(
        change(t, { status: "accepted", slotId: command.slotId, visitOn }, [event(actor.role, { k: "event.accepted", p: { when } })], [update("agent.booked", { name: contractor.name, when, id: t.id })]),
        { contractors },
      );
    }
    case "job.reschedule": {
      const t = ticketIn(command.ticketId, ["accepted"]);
      const contractor = find(state.contractors, t.contractorId!);
      if (!bookableSlots(t, contractor).some((s) => s.id === command.slotId && s.id !== NOW.id)) return refuse("error.slot");
      const contractors = replace(release(t), contractor.id, { freeSlots: find(release(t), contractor.id).freeSlots.filter((x) => x !== command.slotId) });
      const visitOn = nextVisit(command.slotId, now, zone);
      const when = slotText(command.slotId, visitOn);
      const why = clip(command.reason ?? "", 280);
      const p = { name: contractor.name, when, id: t.id };
      return withTicket(change(t, { slotId: command.slotId, visitOn }, [event(actor.role, why ? { k: "event.movedWhy", p: { when, reason: why } } : { k: "event.moved", p: { when } })], [why ? update("agent.movedWhy", { ...p, reason: why }) : update("agent.moved", p)]), { contractors });
    }
    case "job.cancel": {
      const t = ticketIn(command.ticketId, ["accepted"]);
      return withTicket(change(t, { status: "awaiting_approval", ...VISIT, declinedBy: [...t.declinedBy, t.contractorId!] }, [event(actor.role, { k: "event.jobOff", p: { reason: need(command.reason, 280) } })], [update("agent.visitOff", { id: t.id })]), { contractors: release(t) });
    }
    case "job.complete": {
      const t = ticketIn(command.ticketId, ["accepted"]);
      const note = need(command.note, 280);
      if (!(Number.isInteger(command.cents) && command.cents >= 0 && command.cents <= 1_000_000)) return refuse("error.amount");
      // Work under warranty costs nothing and needs no bill.
      const bill = command.cents > 0 && { id: `b${nextId()}`, contractorId: t.contractorId!, ticketId: t.id, reference: need(command.reference, 40), cents: command.cents, status: "review" as const, at: now, ...(command.file && { file: file(command.file) }) };
      return withTicket(change(t, { status: "awaiting_tenant", completionNote: note }, [event(actor.role, { k: "event.completed", p: { note } })], [update("agent.completed", { id: t.id, note })]), {
        bills: bill ? [bill, ...state.bills] : state.bills, contractors: release(t),
      });
    }
  }
}
