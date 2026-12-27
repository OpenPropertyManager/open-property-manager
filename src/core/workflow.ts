import { mayRun } from "./access";
import { estimateFor, isSmallTalk, scriptedAgent, STARTERS, type HomeAgent } from "./agent";
import { checkRow, MAX_ROWS, validDate } from "./csv";
import { rankContractors, visitsOf } from "./dispatch";
import { nextDue } from "./overview";
import { applyPaper, file, isPaper } from "./papers";
import { clip, find, need, refuse, replace, WorkflowError } from "./kit";
import { addDays, dayOf, validZone } from "./time";
import { draftStatement, statementTotal } from "./owners";
import { balanceOf, fitInvoices, increaseChecks, isOverdue, invoicesOf, lateFeeFor, leaseStatus, ONLINE, openCharges, raise, rentersOf, rentAt, chargeFor, cleanIban, validIban } from "./rent";
import { detectHazard, detectHazardIn, hazardOf, type Hazard } from "./safety";
import { defaultRooms, layoutRooms } from "./seed";
import { fold, nextVisit, NOW, SLOTS, slotText } from "./text";
import type { Key } from "@/i18n/catalog";
import type { Actor, Attachment, Command, Contractor, Home, Invoice, Lease, Message, Payment, Slot, Resident, State, Statement, Task, Text, Ticket, TicketEvent, TicketStatus } from "./types";

/**
 * One pure function owns every change: (state, command, who and when) -> state.
 * Commands that are not allowed throw, whoever sends them. The browser demo and
 * the server run exactly this code.
 */

export { WorkflowError };

export type Context = { actor: Actor; now: string; agent?: HomeAgent };

const IMAGE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/;
export const MAX_PHOTO = 400_000;
const MAX_TICKET_FILES = 12;
export const MAX_PLAN = 700_000;
const image = (data: string, max: number) => (data.length <= max && IMAGE.test(data) ? data : refuse("error.image"));

export function bookableSlots(job: Pick<Ticket, "urgency">, contractor: Contractor): Slot[] {
  if (job.urgency === "emergency") return contractor.roundTheClock ? [NOW] : [];
  return SLOTS.filter((s) => contractor.freeSlots.includes(s.id));
}

/** Points a manager should look at before approving a contractor's bill. */
export function billChecks(state: State, billId: string): { ok: boolean; text: Text }[] {
  const bill = state.bills.find((b) => b.id === billId)!;
  const job = state.tickets.find((t) => t.id === bill.ticketId);
  const max = (job?.estimate?.[1] ?? 0) * 100;
  const twice = state.bills.some((b) => b.id !== bill.id && b.contractorId === bill.contractorId && fold(b.reference) === fold(bill.reference));
  return [
    bill.cents <= max ? { ok: true, text: { k: "check.withinEstimate" } } : { ok: false, text: { k: "check.overEstimate", p: { amount: `#eur:${bill.cents - max}` } } },
    job?.status === "closed" && job.contractorId === bill.contractorId ? { ok: true, text: { k: "check.confirmed" } } : { ok: false, text: { k: "check.notConfirmed" } },
    twice ? { ok: false, text: { k: "check.duplicate" } } : { ok: true, text: { k: "check.unique" } },
  ];
}

/** Paid in full closes the invoice. A question stays open until a person answers it. */
function pay(i: Invoice, payment: Payment): Partial<Invoice> {
  const payments = [...(i.payments ?? []), payment];
  const left = balanceOf({ ...i, payments });
  // Money that goes back to the renter opens the invoice again.
  return { payments, ...(i.status === "open" && left <= 0 && { status: "paid" as const }), ...(i.status === "paid" && i.payments && left > 0 && { status: "open" as const }) };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VISIT = { contractorId: undefined, slotId: undefined, visitOn: undefined };

export function apply(state: State, command: Command, ctx: Context): State {
  const { actor, now } = ctx;
  if (!mayRun(state, actor, command)) refuse("error.forbidden");
  const zone = state.settings.timeZone;
  const today = dayOf(now, zone);
  let seq = state.seq;
  const nextId = () => ++seq;
  const done = (patch: Partial<State>): State => ({ ...state, ...patch, seq });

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
  const BACK = (t: Ticket): Partial<Ticket> => ({ status: "awaiting_approval", ...VISIT, completionNote: undefined, rating: undefined, reopened: t.reopened + 1 });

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
        return done({ tickets: tickets.map((x) => (x.id === open.id ? change(x, { ...(back && BACK(x)), acknowledged: false }, [event("system", { k: "event.again" })]) : x)), ...(back && { contractors: outcome(open, false) }) });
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

    const agent = ctx.agent ?? scriptedAgent;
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

  if (isPaper(command)) return applyPaper(state, command, { actor, now, nextId, done });

  switch (command.type) {
    // ---- tenant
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
        change(t, BACK(t),
          [event(by, { k: "event.reopened" })], [update("agent.reopened", { id: t.id })]),
        { contractors },
      );
    }

    case "profile.save":
    case "onboarding.complete": {
      const profile = { phone: need(command.phone, 30), lang: command.lang, contactBy: command.contactBy };
      return done({ residents: replace(state.residents, actor.id, command.type === "profile.save" ? profile : { ...profile, status: "active" }) });
    }

    case "request.send": {
      // A danger is never left in a list of questions. Someone who moved out has no home here to make safe.
      if (detectHazard(command.message) && find(state.residents, actor.id).status === "active") return say(blankTicket(), { text: command.message });
      return done({ requests: [{ id: `q${nextId()}`, residentId: actor.id, message: need(command.message, 1000), at: now, resolved: false }, ...state.requests] });
    }

    // ---- manager: tickets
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

    // ---- files on a repair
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
      return withTicket(change(t, BACK(t), [event("manager", { k: "event.reopenedOffice" })], [update("agent.reopenedOffice", { id: t.id })]));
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

    // ---- manager: people and homes
    case "residents.import": {
      if (!command.rows.length || command.rows.length > MAX_ROWS) return refuse("error.import");
      const homes = [...state.homes];
      const leases = [...state.leases];
      const residents = [...state.residents];
      const taken = new Set(residents.filter((r) => r.status !== "moved_out").map((r) => r.email.toLowerCase()));
      for (const row of command.rows) {
        if (checkRow(row, taken)) return refuse("error.import");
        taken.add(row.email.toLowerCase());
        const key = (h: Pick<Home, "street" | "number" | "city">) => fold(`${h.street}|${h.number}|${h.city}`);
        let home = homes.find((h) => key(h) === key(row));
        if (!home) {
          home = { id: `h${nextId()}`, street: row.street, number: row.number, postalCode: row.postalCode, city: row.city, rooms: defaultRooms(), assets: [] };
          homes.push(home);
        }
        const id = `r${nextId()}`;
        if (row.rentCents) leases.push({ id: `L-${nextId()}`, residentId: id, homeId: home.id, start: row.leaseStart, end: "", rentCents: row.rentCents, serviceCents: row.serviceCents ?? 0, depositCents: 0, dueDay: 1 });
        residents.push({ id, name: row.name, email: row.email, phone: row.phone, homeId: home.id, status: "imported", leaseStart: row.leaseStart, lang: row.lang ?? "en", contactBy: "email" });
      }
      return done({ homes, residents, leases });
    }

    case "resident.invite": {
      const r = find(state.residents, command.residentId);
      if (r.status !== "imported" && r.status !== "invited") return refuse("error.status");
      return done({ residents: replace(state.residents, r.id, { status: "invited" }) });
    }
    case "resident.moveOut": {
      const leaving = find(state.residents, command.residentId);
      const on = command.on || today;
      if (!validDate(on)) return refuse("error.dates");
      // With others on the lease, it goes on in the name of the next one.
      const stays = (l: Lease): Lease => {
        const left = rentersOf(l).filter((id) => id !== leaving.id);
        return ends({ ...l, residentId: left[0], coIds: left.slice(1) }, state.residents);
      };
      // When everyone who is left has a last day, the lease ends on the latest one.
      const ends = (l: Lease, people: Resident[]): Lease => {
        const days = rentersOf(l).map((id) => people.find((r) => r.id === id)?.leavingOn);
        const end = days.every(Boolean) ? (days as string[]).sort().at(-1)! : "";
        return end && end >= l.start && (!l.end || l.end > end) ? { ...l, end } : l;
      };
      const changed = (leases: Lease[]) => ({ leases, invoices: leases.reduce((list, l, n) => fitInvoices(list, state.leases[n], l, today, now), state.invoices) });
      const joint = (l: Lease) => rentersOf(l).length > 1 && rentersOf(l).includes(leaving.id) && leaseStatus(l, today) !== "ended";
      if (on > today) {
        // The lease ends on that day; a task reminds the manager to hand over the home and close the account.
        const running = state.leases.some((l) => l.residentId === leaving.id && (!l.end || l.end > on) && l.start > on);
        if (running) return refuse("error.dates");
        const task: Task = { id: `t${nextId()}`, title: { k: "task.moveOut", p: { name: leaving.name } }, due: on, homeId: leaving.homeId, repeat: "none", done: false };
        const residents = replace(state.residents, leaving.id, { leavingOn: on });
        return done({ ...changed(state.leases.map((l) => (joint(l) ? ends(l, residents) : l.residentId === leaving.id && (!l.end || l.end > on) ? { ...l, end: on } : l))), residents, tasks: [...state.tasks, task] });
      }
      // The lease stops too, so the next rent run charges nothing after today.
      const leases = state.leases.map((l) => (joint(l) ? stays(l) : l.residentId === command.residentId && (!l.end || l.end > today) ? { ...l, end: today } : l));
      return done({ residents: replace(state.residents, command.residentId, { status: "moved_out", leavingOn: undefined }), ...changed(leases) });
    }

    // Undoes a mistake. The lease keeps its end date, so rent only continues when a manager changes that.
    case "resident.restore": {
      const r = find(state.residents, command.residentId);
      if (r.status !== "moved_out") return refuse("error.status");
      if (state.residents.some((x) => x.id !== r.id && x.status !== "moved_out" && x.email.toLowerCase() === r.email.toLowerCase())) return refuse("error.emailUsed");
      return done({ residents: replace(state.residents, r.id, { status: "active" }) });
    }
    case "resident.save": {
      const r = command.resident;
      const old = r.id ? find(state.residents, r.id) : undefined;
      const email = need(r.email, 120);
      if (!EMAIL.test(email)) return refuse("error.email");
      if (state.residents.some((x) => x.id !== old?.id && x.status !== "moved_out" && x.email.toLowerCase() === email.toLowerCase())) return refuse("error.emailUsed");
      if (!validDate(r.leaseStart)) return refuse("error.dates");
      find(state.homes, r.homeId);
      // Repairs, leases and invoices belong to the home where they happened.
      if (old && old.homeId !== r.homeId && [state.leases, state.tickets].some((list: { residentId: string }[]) => list.some((x) => x.residentId === old.id) || state.leases.some((l) => rentersOf(l).includes(old.id)))) return refuse("error.homeInUse");
      const fields = { name: need(r.name, 120), email, phone: clip(r.phone, 30), homeId: r.homeId, leaseStart: r.leaseStart, lang: r.lang };
      if (old) return done({ residents: replace(state.residents, old.id, fields) });
      const made: Resident = { id: `r${nextId()}`, ...fields, status: "imported", contactBy: "email" };
      return done({ residents: [...state.residents, made] });
    }
    case "resident.remove": {
      const r = find(state.residents, command.residentId);
      if (r.status === "active" || [state.invoices, state.tickets, state.requests, state.documents].some((list: { residentId?: string }[]) => list.some((x) => x.residentId === r.id)) || state.inspections.some((i) => i.renterIds.includes(r.id))) return refuse("error.inUse");
      return done({ residents: state.residents.filter((x) => x.id !== r.id), leases: state.leases.filter((l) => l.residentId !== r.id || l.coIds?.length).map((l) => (rentersOf(l).includes(r.id) ? { ...l, residentId: rentersOf(l).find((id) => id !== r.id)!, coIds: rentersOf(l).filter((id) => id !== r.id).slice(1) } : l)) });
    }

    case "home.save": {
      const h = command.home;
      const fields = { street: need(h.street, 80), number: need(h.number, 12), postalCode: need(h.postalCode, 12), city: need(h.city, 60) };
      const key = (x: typeof fields) => fold(`${x.street}|${x.number}|${x.city}`);
      if (state.homes.some((x) => x.id !== h.id && key(x) === key(fields))) return refuse("error.homeExists");
      if (!h.id) return done({ homes: [...state.homes, { id: `h${nextId()}`, ...fields, rooms: defaultRooms(), assets: [] }] });
      find(state.homes, h.id);
      return done({ homes: replace(state.homes, h.id, fields) });
    }
    case "home.remove": {
      const h = find(state.homes, command.homeId);
      if ([state.residents, state.leases, state.tickets, state.tasks, state.documents, state.inspections].some((list: { homeId?: string }[]) => list.some((x) => x.homeId === h.id))) return refuse("error.inUse");
      return done({ homes: state.homes.filter((x) => x.id !== h.id) });
    }
    case "home.rooms": {
      const h = find(state.homes, command.homeId);
      if (!command.rooms.length || command.rooms.length > 12) return refuse("error.rooms");
      const rooms = layoutRooms(command.rooms.map((x) => {
        const old = h.rooms.find((y) => y.id === x.id);
        const name = clip(x.name, 40);
        if (!name && !old) return refuse("error.required");
        // An empty name keeps the old one, which may be translated.
        return { id: old?.id ?? `room${nextId()}`, name: name || old!.name };
      }));
      if (new Set(rooms.map((x) => x.id)).size !== rooms.length) return refuse("error.rooms");
      const assets = h.assets.map((a) => (rooms.some((x) => x.id === a.roomId) ? a : { ...a, roomId: rooms[0].id }));
      return done({ homes: replace(state.homes, h.id, { rooms, assets }) });
    }
    case "home.plan":
      find(state.homes, command.homeId);
      return done({ homes: replace(state.homes, command.homeId, { planImage: command.image ? image(command.image, MAX_PLAN) : undefined }) });

    case "asset.save": {
      const h = find(state.homes, command.homeId);
      const a = command.asset;
      if (!h.rooms.some((r) => r.id === a.roomId)) return refuse("error.notFound");
      const saved = { id: a.id ?? `a${nextId()}`, name: need(a.name, 60), detail: clip(a.detail, 160), roomId: a.roomId };
      return done({ homes: replace(state.homes, h.id, { assets: a.id ? replace(h.assets, a.id, saved) : [...h.assets, saved] }) });
    }
    case "asset.remove": {
      const h = find(state.homes, command.homeId);
      return done({ homes: replace(state.homes, h.id, { assets: h.assets.filter((a) => a.id !== command.assetId) }) });
    }

    case "contractor.save": {
      const c = command.contractor;
      if (!c.trades.length) return refuse("error.trade");
      if (!(c.hourlyRate >= 1 && c.hourlyRate <= 500)) return refuse("error.amount");
      const email = clip(c.email ?? "", 120);
      if (email && !EMAIL.test(email)) return refuse("error.email");
      if (c.gasUntil && !validDate(c.gasUntil)) return refuse("error.dates");
      const fields = { email, phone: clip(c.phone ?? "", 30), name: need(c.name, 80), trades: c.trades, gasCertified: c.gasCertified, gasUntil: (c.gasCertified && c.gasUntil) || undefined, roundTheClock: c.roundTheClock, hourlyRate: Math.round(c.hourlyRate) };
      if (c.id) {
        find(state.contractors, c.id);
        return done({ contractors: replace(state.contractors, c.id, fields) });
      }
      return done({
        contractors: [...state.contractors, {
          id: `c${nextId()}`, ...fields, planned: [], freeSlots: ["0-pm", "2-am", "3-pm"],
          visits: 0, firstTimeFixes: 0, ratingSum: 0, ratingCount: 0, archived: false,
        }],
      });
    }
    // Archived, never deleted: repairs and bills keep pointing at a real record.
    case "contractor.archive":
      find(state.contractors, command.contractorId);
      return done({ contractors: replace(state.contractors, command.contractorId, { archived: command.archived }) });

    // ---- manager: money
    case "invoice.create": {
      const r = find(state.residents, command.residentId);
      if (r.status === "moved_out" || !validDate(command.due) || !validDate(`${command.month}-01`)) return refuse("error.required");
      const lines = command.lines.map((l) => ({ label: need(l.label, 60), cents: l.cents, ...(l.service && command.rent && { service: true }) }));
      if (!lines.length || lines.length > 10 || lines.some((l) => !(Number.isInteger(l.cents) && l.cents > 0 && l.cents <= 10_000_000))) return refuse("error.amount");
      const lease = command.rent ? state.leases.find((l) => rentersOf(l).includes(r.id) && chargeFor(l, command.month)) : undefined;
      if (command.rent && state.invoices.some((i) => i.month === command.month && !i.kind && i.status !== "cancelled" && ((i.residentId === r.id && (i.rent || i.leaseId)) || (lease && i.leaseId === lease.id)))) return refuse("error.alreadyCharged");
      return done({ invoices: [{ id: `F-${3000 + nextId()}`, residentId: r.id, month: command.month, due: command.due, lines, status: "open", remindedAt: [], ...(command.rent && { rent: true }), ...(lease && { leaseId: lease.id }) }, ...state.invoices] });
    }
    case "lease.save": {
      const l = command.lease;
      const old = l.id ? find(state.leases, l.id) : undefined;
      const r = find(state.residents, old?.residentId ?? l.residentId);
      if (!old && r.status === "moved_out") return refuse("error.status");
      if (!validDate(l.start) || (l.end && (!validDate(l.end) || l.end < l.start))) return refuse("error.dates");
      if (![l.rentCents, l.serviceCents, l.depositCents].every((c) => Number.isInteger(c) && c >= 0 && c <= 10_000_000) || !l.rentCents) return refuse("error.amount");
      if (!(Number.isInteger(l.dueDay) && l.dueDay >= 1 && l.dueDay <= 28)) return refuse("error.dueDay");
      const coIds = [...new Set(l.coIds ?? [])].filter((id) => id !== r.id);
      if (coIds.length > 7 || coIds.some((id) => { const x = find(state.residents, id); return x.status === "moved_out" || x.homeId !== (old?.homeId ?? r.homeId); })) return refuse("error.coRenter");
      // One lease at a time per renter, so nobody pays twice for the same month.
      const clash = state.leases.some((x) => x.id !== old?.id && rentersOf(x).some((id) => id === r.id || coIds.includes(id)) && leaseStatus(x, x.start) !== "ended" && (!x.end || x.end >= l.start) && (!l.end || l.end >= x.start));
      if (clash) return refuse("error.leaseOverlap");
      const saved: Lease = {
        id: old?.id ?? `L-${nextId()}`, residentId: r.id, ...(coIds.length && { coIds }), homeId: old?.homeId ?? r.homeId, start: l.start, end: l.end,
        rentCents: l.rentCents, serviceCents: l.serviceCents, depositCents: l.depositCents, dueDay: l.dueDay,
      };
      if (old?.increases) {
        if (l.rentCents === rentAt(old, today)) Object.assign(saved, { rentCents: old.rentCents, increases: old.increases });
        else {
          // A new rent now: announced percentages apply to it.
          let rent = l.rentCents;
          saved.increases = old.increases.filter((i) => i.from > today).map((i) => ({ ...i, rentCents: (rent = raise(rent, i.bp)) }));
        }
      }
      // Without a last day, nobody is leaving any more.
      const residents = old && !l.end && state.residents.some((x) => x.leavingOn && rentersOf(saved).includes(x.id)) ? state.residents.map((x) => (rentersOf(saved).includes(x.id) ? { ...x, leavingOn: undefined } : x)) : state.residents;
      return done(old ? { leases: replace(state.leases, saved.id, saved), invoices: fitInvoices(state.invoices, old, saved, today, now), residents } : { leases: [saved, ...state.leases] });
    }
    case "lease.remove": {
      const l = find(state.leases, command.leaseId);
      if (state.invoices.some((i) => i.leaseId === l.id && (i.status !== "cancelled" || i.payments?.length)) || state.settlements.some((x) => x.leaseId === l.id)) return refuse("error.inUse");
      return done({ leases: state.leases.filter((x) => x.id !== l.id) });
    }
    case "rent.run": {
      const charges = openCharges(state, command.month).filter((c) => command.leaseIds.includes(c.lease.id));
      if (!charges.length) return refuse("error.nothingToCharge");
      const made = charges.map((c): Invoice => ({ id: `F-${3000 + nextId()}`, residentId: c.lease.residentId, leaseId: c.lease.id, month: c.month, due: c.due, lines: c.lines, status: "open", remindedAt: [] }));
      return done({ invoices: [...made, ...state.invoices] });
    }
    case "payments.record": {
      if (!command.rows.length || command.rows.length > 500) return refuse("error.required");
      const known = new Set(state.invoices.flatMap((i) => (i.payments ?? []).map((p) => p.bankId)));
      let invoices = state.invoices;
      for (const row of command.rows) {
        if (row.bankId && known.has(row.bankId)) continue; // this bank line was imported before
        const i = find(invoices, row.invoiceId);
        if (i.status === "paid" || i.status === "cancelled") return refuse("error.status");
        if (!validDate(row.on) || row.on > addDays(today, 1)) return refuse("error.dates");
        // Paying too much happens. The invoice then shows what the renter can get back.
        if (!(Number.isInteger(row.cents) && row.cents > 0 && row.cents <= 10_000_000)) return refuse("error.amount");
        invoices = replace(invoices, i.id, pay(i, { id: `p${nextId()}`, cents: row.cents, on: row.on, reference: clip(row.reference, 120), ...(row.bankId && { bankId: row.bankId }), ...(row.iban && validIban(row.iban) && { iban: row.iban }) }));
      }
      return invoices === state.invoices ? state : done({ invoices });
    }
    case "payment.online": {
      // The payments with this number always add up to what the provider kept, however often and in whatever order it calls.
      // The money is real, whatever happened to the invoice in the meantime.
      const i = find(state.invoices, command.invoiceId);
      const bankId = `${ONLINE}${command.ref}`;
      if (i.undone?.includes(bankId)) return state;
      if (![command.cents, command.backCents].every((n) => Number.isInteger(n) && n >= 0 && n <= 10_000_000) || !validDate(command.on)) return refuse("error.amount");
      const mine = (i.payments ?? []).filter((p) => p.bankId === bankId);
      const cents = Math.max(0, command.cents - command.backCents) - mine.reduce((sum, p) => sum + p.cents, 0);
      if (!cents) return state;
      return done({ invoices: replace(state.invoices, i.id, pay(i, { id: `p${nextId()}`, cents, on: mine.length ? today : command.on, reference: clip(command.reference, 120), bankId })) });
    }
    case "payment.remove": {
      const p = find(state.invoices, command.invoiceId).payments?.find((x) => x.id === command.paymentId);
      if (!p) return refuse("error.notFound");
      // Money that was moved goes back on both sides.
      const ids = p.moved ? [command.invoiceId, p.moved] : [command.invoiceId];
      return done({
        invoices: state.invoices.map((i) => {
          if (!ids.includes(i.id)) return i;
          // An online payment goes with its refunds, and stays away when the provider reports it again.
          const online = p.bankId?.startsWith(ONLINE) ? p.bankId : undefined;
          const payments = (i.payments ?? []).filter((x) => x.id !== p.id && !(online && x.bankId === online));
          const left = balanceOf({ ...i, payments });
          return { ...i, payments, ...(online && { undone: [...(i.undone ?? []), online] }), status: i.status === "paid" && left > 0 ? "open" : i.status === "open" && left <= 0 ? "paid" : i.status };
        }),
      });
    }
    case "credit.use": {
      const i = find(state.invoices, command.invoiceId);
      const credit = -balanceOf(i);
      if (credit <= 0 || i.status === "disputed") return refuse("error.status");
      const id = `p${nextId()}`;
      const give = (cents: number, moved?: string) => replace(state.invoices, i.id, { payments: [...(i.payments ?? []), { id, cents: -cents, on: today, reference: "", ...(moved && { moved }) }] });
      if (!command.to) return done({ invoices: give(credit) });
      const to = find(state.invoices, command.to);
      if (to.id === i.id || to.status !== "open" || !(invoicesOf(state, i.residentId).includes(to) || invoicesOf(state, to.residentId).includes(i))) return refuse("error.status");
      const cents = Math.min(credit, balanceOf(to));
      return done({ invoices: replace(give(cents, to.id), to.id, pay(to, { id, cents, on: today, reference: "", moved: i.id })) });
    }
    case "rent.increase": {
      const { from, bp } = command;
      if (!validDate(from) || !from.endsWith("-01") || from <= today) return refuse("error.raiseDate");
      if (!(Number.isInteger(bp) && bp >= 1 && bp <= 2500)) return refuse("error.percent");
      const checks = increaseChecks(state, from, bp).filter((c) => command.leaseIds.includes(c.lease.id));
      if (!checks.length || checks.length !== new Set(command.leaseIds).size || checks.some((c) => c.blocked)) return refuse("error.raise");
      const to = new Map(checks.map((c) => [c.lease.id, c.to]));
      return done({ leases: state.leases.map((l) => (to.has(l.id) ? { ...l, increases: [...(l.increases ?? []), { from, bp, rentCents: to.get(l.id)!, at: now }] } : l)) });
    }
    case "rent.increase.cancel": {
      const l = find(state.leases, command.leaseId);
      const last = l.increases?.at(-1);
      if (last?.from !== command.from) return refuse("error.notFound");
      if (last.from <= today || state.invoices.some((i) => i.leaseId === l.id && i.month >= last.from.slice(0, 7))) return refuse("error.raiseCharged");
      return done({ leases: replace(state.leases, l.id, { increases: l.increases!.slice(0, -1) }) });
    }
    case "invoices.remind": {
      // Everyone who is late and has had no reminder in the last three days.
      const due = state.invoices.filter((i) => command.invoiceIds.includes(i.id) && isOverdue(i, today) && !(i.remindedAt.length && Date.parse(now) - Date.parse(i.remindedAt.at(-1)!) < 3 * 864e5));
      if (!due.length) return refuse("error.nobodyLate");
      return done({ invoices: state.invoices.map((i) => (due.includes(i) ? { ...i, remindedAt: [...i.remindedAt, now] } : i)) });
    }

    // ---- manager: owners and tasks
    case "owner.save": {
      const o = command.owner;
      const old = o.id ? find(state.owners, o.id) : undefined;
      const email = need(o.email, 120).toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return refuse("error.email");
      if (state.owners.some((x) => x.id !== old?.id && x.email === email)) return refuse("error.emailTaken");
      if (!(Number.isInteger(o.feeBp) && o.feeBp >= 0 && o.feeBp <= 5000)) return refuse("error.percent");
      if (!validDate(o.since)) return refuse("error.dates");
      if (command.homeIds.some((id) => !state.homes.some((h) => h.id === id))) return refuse("error.notFound");
      const saved = { id: old?.id ?? `o${nextId()}`, name: need(o.name, 80), email, feeBp: o.feeBp, since: o.since, archived: old?.archived ?? false };
      const homes = state.homes.map((h) => {
        const mine = command.homeIds.includes(h.id);
        return mine === (h.ownerId === saved.id) ? h : { ...h, ownerId: mine ? saved.id : undefined };
      });
      return done({ owners: old ? replace(state.owners, saved.id, saved) : [...state.owners, saved], homes });
    }
    case "owner.archive":
      find(state.owners, command.ownerId);
      return done({ owners: replace(state.owners, command.ownerId, { archived: command.archived }) });
    case "statement.publish": {
      find(state.owners, command.ownerId);
      const { ownerId, month } = command;
      if (!validDate(`${month}-01`) || month > today.slice(0, 7)) return refuse("error.dates");
      if (state.statements.some((s) => s.ownerId === ownerId && s.month >= month)) return refuse("error.statementExists");
      const lines = draftStatement(state, ownerId, month);
      if (!lines.length) return refuse("error.statementEmpty");
      // Someone may have changed a payment while this was on screen.
      if (statementTotal({ lines }) !== command.totalCents) return refuse("error.statementChanged");
      const statement: Statement = { id: `S-${nextId()}`, ownerId, month, at: now, lines };
      return done({ statements: [statement, ...state.statements] });
    }
    case "task.save": {
      const x = command.task;
      const old = x.id ? find(state.tasks, x.id) : undefined;
      if (!validDate(x.due)) return refuse("error.dates");
      if (x.homeId) find(state.homes, x.homeId);
      const saved: Task = { ...old, id: old?.id ?? `t${nextId()}`, title: need(x.title, 120), due: x.due, homeId: x.homeId, repeat: x.repeat, done: false, day: Number(x.due.slice(8)) };
      return done({ tasks: old ? replace(state.tasks, saved.id, saved) : [...state.tasks, saved] });
    }
    case "task.done": {
      const x = find(state.tasks, command.taskId);
      if (x.done) return refuse("error.status");
      return done({ tasks: replace(state.tasks, x.id, x.repeat === "none" ? { done: true, lastDone: today } : { due: nextDue(x.due, x.repeat, today, x.day), lastDone: today }) });
    }
    case "task.remove":
      return done({ tasks: state.tasks.filter((x) => x.id !== command.taskId) });
    case "invoice.remind": {
      const i = find(state.invoices, command.invoiceId);
      if (i.status !== "open") return refuse(i.status === "disputed" ? "error.disputed" : "error.status");
      const last = i.remindedAt.at(-1);
      if (last && Date.parse(now) - Date.parse(last) < 3 * 864e5) return refuse("error.reminded");
      return done({ invoices: replace(state.invoices, i.id, { remindedAt: [...i.remindedAt, now] }) });
    }
    case "invoice.fee": {
      const i = find(state.invoices, command.invoiceId);
      const fee = lateFeeFor(state.settings, i, now);
      return fee ? done({ invoices: replace(state.invoices, i.id, { lines: [...i.lines, { label: { k: "line.late" }, cents: fee }] }) }) : refuse("error.lateFee");
    }
    case "invoice.paid": {
      const i = find(state.invoices, command.invoiceId);
      return i.status === "open" ? done({ invoices: replace(state.invoices, i.id, pay(i, { id: `p${nextId()}`, cents: balanceOf(i), on: today, reference: "" })) }) : refuse("error.status");
    }
    case "invoice.cancel": {
      const i = find(state.invoices, command.invoiceId);
      if (i.status !== "open") return refuse(i.status === "disputed" ? "error.disputeFirst" : "error.status");
      if (i.payments?.length) return refuse("error.hasPayments");
      // The settlement it came from can then be made again.
      return done({ settlements: state.settlements.some((s) => s.invoiceId === i.id) ? state.settlements.filter((s) => s.invoiceId !== i.id) : state.settlements, invoices: replace(state.invoices, i.id, { status: "cancelled", cancelled: { reason: need(command.reason, 280), at: now } }) });
    }
    case "invoice.lower": {
      const i = find(state.invoices, command.invoiceId);
      if (i.status !== "open" && i.status !== "paid") return refuse(i.status === "disputed" ? "error.disputeFirst" : "error.status");
      const total = i.lines.reduce((sum, l) => sum + l.cents, 0);
      if (!(Number.isInteger(command.cents) && command.cents > 0 && command.cents <= total)) return refuse("error.amount");
      const lines = [...i.lines, { label: { k: "line.correctionFor" as const, p: { reason: need(command.reason, 120) } }, cents: -command.cents }];
      return done({ invoices: replace(state.invoices, i.id, { lines, ...(i.status === "open" && balanceOf({ ...i, lines }) <= 0 && { status: "paid" as const }) }) });
    }
    case "invoice.resolve": {
      const i = find(state.invoices, command.invoiceId);
      if (i.status !== "disputed" || !i.dispute) return refuse("error.status");
      const answer = need(command.answer, 600);
      const cents = command.correctionCents ?? 0;
      const total = i.lines.reduce((sum, l) => sum + l.cents, 0);
      if (command.outcome === "corrected" && !(Number.isInteger(cents) && cents > 0 && cents <= total)) return refuse("error.amount");
      const patch: Partial<Invoice> = {
        status: "open",
        dispute: { ...i.dispute, answer, outcome: command.outcome },
        lines: command.outcome === "corrected" ? [...i.lines, { label: { k: "line.correction" }, cents: -cents }] : i.lines,
      };
      // Someone may already have paid what is left after the answer.
      if (balanceOf({ ...i, ...patch }) <= 0) patch.status = "paid";
      const invoices = replace(state.invoices, i.id, patch);
      const t = state.tickets.find((x) => x.invoiceId === i.id && x.status === "awaiting_approval" && !x.trade);
      if (!t) return done({ invoices });
      const outcome: Text = { k: command.outcome === "corrected" ? "agent.corrected" : "agent.upheld", p: { id: i.id, answer } };
      return withTicket(change(t, { status: "closed" }, [event("manager", { k: "event.disputeAnswered" })], [{ from: "agent", tone: "update", text: outcome }]), { invoices });
    }

    case "bill.decide": {
      const b = find(state.bills, command.billId);
      if (b.status !== "review") return refuse("error.status");
      return done({ bills: replace(state.bills, b.id, command.approved ? { status: "approved", reason: undefined } : { status: "rejected", reason: need(command.reason ?? "", 280) }) });
    }
    case "bill.paid": {
      const b = find(state.bills, command.billId);
      if (b.status !== "approved") return refuse("error.status");
      return done({ bills: replace(state.bills, b.id, { status: "paid" }) });
    }
    // Undoes a mistake, one step at a time. What is on a published statement stays approved.
    case "bill.reopen": {
      const b = find(state.bills, command.billId);
      if (b.status === "paid") return done({ bills: replace(state.bills, b.id, { status: "approved" }) });
      if (b.status !== "approved") return refuse("error.status");
      if (state.statements.some((s) => s.lines.some((l) => l.ref === b.id))) return refuse("error.onStatement");
      return done({ bills: replace(state.bills, b.id, { status: "review" }) });
    }

    // ---- manager: knowledge, requests, settings
    case "entry.save": {
      const e = command.entry;
      const saved = {
        id: e.id ?? `k${nextId()}`, category: need(e.category, 40), question: need(e.question, 200), answer: need(e.answer, 1500),
        keywords: e.keywords.map((w) => clip(w, 40)).filter(Boolean).slice(0, 12),
      };
      return done({ entries: e.id ? replace(state.entries, e.id, saved) : [...state.entries, saved] });
    }
    case "entry.remove":
      return done({ entries: state.entries.filter((e) => e.id !== command.entryId) });
    case "request.answer":
      find(state.requests, command.requestId);
      return done({ requests: replace(state.requests, command.requestId, { resolved: true, answer: need(command.answer, 1000) }) });
    case "request.resolve":
      return done({ requests: replace(state.requests, command.requestId, { resolved: command.resolved }) });
    case "settings.save": {
      const s = command.settings;
      const iban = cleanIban(s.iban ?? "");
      if (iban && !validIban(iban)) return refuse("error.iban");
      if (s.timeZone && !validZone(s.timeZone)) return refuse("error.zone");
      const lateFeeCents = s.lateFeeCents ?? 0, lateFeeDays = s.lateFeeDays ?? 14;
      if (!(Number.isInteger(lateFeeCents) && lateFeeCents >= 0 && lateFeeCents <= 50_000 && Number.isInteger(lateFeeDays) && lateFeeDays >= 1 && lateFeeDays <= 90)) return refuse("error.amount");
      const backupEmail = clip(s.backupEmail ?? "", 120);
      if (backupEmail && !EMAIL.test(backupEmail)) return refuse("error.email");
      return done({ settings: { emergencyPhone: clip(s.emergencyPhone ?? "", 40) || undefined, backupEmail: backupEmail || undefined, timeZone: s.timeZone || undefined, lateFeeCents, lateFeeDays, iban, orgName: need(s.orgName, 80), email: need(s.email, 120), phone: need(s.phone, 40), address: need(s.address, 160) } });
    }

    // ---- contractor, or a manager who has them on the phone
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
    case "bill.correct": {
      const b = find(state.bills, command.billId);
      if (b.status !== "review" && b.status !== "rejected") return refuse("error.status");
      if (!(Number.isInteger(command.cents) && command.cents > 0 && command.cents <= 1_000_000)) return refuse("error.amount");
      return done({ bills: replace(state.bills, b.id, { cents: command.cents, reference: need(command.reference, 40), status: "review", reason: undefined, ...(command.file && { file: file(command.file) }) }) });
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
