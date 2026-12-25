import { mayRun } from "./access";
import { estimateFor, scriptedAgent, STARTERS, type HomeAgent } from "./agent";
import { checkRow, MAX_ROWS, validDate } from "./csv";
import { rankContractors } from "./dispatch";
import { balanceOf, leaseStatus, openCharges } from "./rent";
import { detectHazard, hazardOf, type Hazard } from "./safety";
import { defaultRooms } from "./seed";
import { fold, nextVisit, NOW, SLOTS, slotText } from "./text";
import type { Key } from "@/i18n/catalog";
import type { Actor, Command, Contractor, Home, Invoice, Lease, Message, Payment, Slot, State, Text, Ticket, TicketEvent, TicketStatus } from "./types";

/**
 * One pure function owns every change: (state, command, who and when) -> state.
 * Commands that are not allowed throw, whoever sends them. The browser demo and
 * the server run exactly this code.
 */

export class WorkflowError extends Error {
  constructor(readonly key: Key) {
    super(key);
  }
}
const refuse = (key: Key): never => {
  throw new WorkflowError(key);
};

export type Context = { actor: Actor; now: string; agent?: HomeAgent };

const clip = (s: string, max: number) => String(s ?? "").trim().slice(0, max);
const need = (s: string, max: number) => clip(s, max) || refuse("error.required");

const IMAGE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/;
export const MAX_PHOTO = 400_000;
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

const replace = <T extends { id: string }>(list: T[], id: string, patch: Partial<T>) => list.map((x) => (x.id === id ? { ...x, ...patch } : x));
const find = <T extends { id: string }>(list: T[], id: string): T => list.find((x) => x.id === id) ?? refuse("error.notFound");

/** Paid in full closes the invoice. A question stays open until a person answers it. */
function pay(i: Invoice, payment: Payment): Partial<Invoice> {
  const payments = [...(i.payments ?? []), payment];
  return { payments, ...(i.status === "open" && balanceOf({ ...i, payments }) <= 0 && { status: "paid" as const }) };
}

/** New homes from an import have no coordinates yet; give them a stable spot on the demo map. */
function placeOnMap(address: string) {
  let h = 7;
  for (const c of address) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return { x: 1.5 + (h % 500) / 100, y: 1 + ((h >>> 9) % 280) / 100 };
}

export function apply(state: State, command: Command, ctx: Context): State {
  const { actor, now } = ctx;
  if (!mayRun(state, actor, command)) refuse("error.forbidden");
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

  function ticketIn(id: string, allowed: TicketStatus[]): Ticket {
    const t = find(state.tickets, id);
    return allowed.includes(t.status) ? t : refuse("error.status");
  }

  function blankTicket(offset = 0): Ticket {
    const me = find(state.residents, actor.id);
    return {
      id: `T-${101 + state.tickets.length + offset}`, residentId: me.id, homeId: me.homeId, title: { k: "ticket.newTitle" }, description: "",
      urgency: "routine", needsGasCertificate: false, status: "intake", acknowledged: true, human: false, declinedBy: [], reopened: 0,
      messages: [], quickReplies: [], draft: null, events: [], createdAt: now, updatedAt: now,
    };
  }

  const alarm = (h: Hazard, description: string): Partial<Ticket> => ({
    title: h.title, description, trade: h.trade, urgency: "emergency", why: { k: "whyUrgency.rule" }, needsGasCertificate: h.gas, estimate: [120, 350],
    status: "awaiting_approval", acknowledged: false, draft: null, quickReplies: [],
  });

  function say(t: Ticket, said: { text: string; choice?: string; photo?: string }): State {
    const text = clip(said.text, 1000) || (said.photo ? "📷" : refuse("error.required"));
    const photo = said.photo ? image(said.photo, MAX_PHOTO) : undefined;
    const from: Omit<Message, "id" | "at"> = { from: "tenant", text, ...(photo && { photo }) };

    const alarmed = (hazard: Hazard) => {
      const safety = (id: string): Omit<Message, "id" | "at"> => ({
        from: "agent", tone: "danger", text: { k: "agent.danger", p: { message: hazard.message, id } }, steps: hazard.steps,
      });
      const alerted = [event("system", { k: "event.rule" })];
      if (t.status === "intake") return withTicket(change(t, alarm(hazard, text), alerted, [from, safety(t.id)]));
      // This conversation is about something else: open a separate emergency, once.
      const open = state.tickets.find((x) => x.residentId === actor.id && x.urgency === "emergency" && x.status !== "closed" && JSON.stringify(x.title) === JSON.stringify(hazard.title));
      const id = open?.id ?? blankTicket().id;
      const here = change(t, {}, [], [from, safety(id)]);
      const tickets = state.tickets.map((x) => (x.id === t.id ? here : x));
      if (open) return done({ tickets });
      return done({ tickets: [change(blankTicket(), alarm(hazard, text), alerted, [from, safety(id)]), ...tickets] });
    };
    const hazard = detectHazard(text);
    if (hazard) return alarmed(hazard);

    if (said.choice === "reply.solved")
      return withTicket(change(t, { status: "closed", quickReplies: [], draft: null }, [event("tenant", { k: "event.answered" })], [from, update("agent.answered")]));
    if (t.human) return withTicket(change(t, { quickReplies: [] }, [], [from]));

    const turn = (ctx.agent ?? scriptedAgent).respond({
      text, choice: said.choice, photo, ticket: t, entries: state.entries,
      home: find(state.homes, t.homeId), resident: find(state.residents, t.residentId),
      invoices: state.invoices.filter((i) => i.residentId === t.residentId),
    });
    if (turn.hazard) return alarmed(hazardOf(turn.hazard));
    const raise = turn.worse && t.urgency === "routine";
    const title: Text = turn.draft?.kind === "repair" ? turn.draft.title : turn.invoiceId ? { k: "ticket.invoiceTitle", p: { id: turn.invoiceId } } : t.description ? t.title : { k: "ticket.questionTitle" };
    return withTicket(
      change(
        t,
        {
          // A slow answer can arrive after the request was sent.
          quickReplies: t.status === "intake" ? turn.quickReplies : [],
          draft: t.status === "intake" ? turn.draft : null,
          ...(t.status === "intake" && { title, description: t.description || text, invoiceId: turn.invoiceId ?? t.invoiceId }),
          ...(raise && { urgency: "urgent" as const, why: { k: "whyUrgency.worse" as const } }),
        },
        raise ? [event("agent", { k: "event.raised" })] : [],
        [from, { from: "agent", text: turn.text, ...(turn.steps && { steps: turn.steps }) }],
      ),
    );
  }

  switch (command.type) {
    // ---- tenant
    case "ticket.start":
      return say({ ...blankTicket(), invoiceId: command.invoiceId }, command);
    case "ticket.say":
      return say(ticketIn(command.ticketId, ["intake", "awaiting_approval", "offered", "accepted", "awaiting_tenant"]), command);

    case "ticket.discard": {
      const t = ticketIn(command.ticketId, ["intake"]);
      return withTicket(change(t, { draft: null, quickReplies: STARTERS, description: "" }, [], [{ from: "agent", text: { k: "agent.startOver" } }]));
    }

    case "ticket.submit": {
      const t = ticketIn(command.ticketId, ["intake"]);
      const d = t.draft;
      if (!d?.ready) return refuse("error.notReady");
      if (d.kind === "dispute") {
        const invoice = find(state.invoices, d.invoiceId);
        if (invoice.status !== "open" || invoice.residentId !== actor.id) return refuse("error.status");
        return withTicket(
          change(t, { status: "awaiting_approval", description: d.reason, invoiceId: invoice.id, title: { k: "ticket.disputeTitle", p: { id: invoice.id } }, draft: null, quickReplies: [] },
            [event("tenant", { k: "event.disputed" })], [update("agent.disputeSent", { id: invoice.id })]),
          { invoices: replace(state.invoices, invoice.id, { status: "disputed", dispute: { reason: d.reason, at: now } }) },
        );
      }
      if (!d.roomId) return refuse("error.notReady");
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

    case "ticket.verify": {
      const t = ticketIn(command.ticketId, ["awaiting_tenant"]);
      const rating = command.rating;
      if (rating !== undefined && !(Number.isInteger(rating) && rating >= 1 && rating <= 5)) return refuse("error.rating");
      // One verified outcome per visit. A repair that already came back no longer counts as a first-time fix.
      const firstTime = command.solved && t.reopened === 0;
      const contractors = state.contractors.map((c) =>
        c.id !== t.contractorId ? c : {
          ...c, visits: c.visits + 1, firstTimeFixes: c.firstTimeFixes + (firstTime ? 1 : 0),
          ratingSum: c.ratingSum + (rating ?? 0), ratingCount: c.ratingCount + (rating ? 1 : 0),
        },
      );
      if (command.solved)
        return withTicket(change(t, { status: "closed", rating }, [event("tenant", { k: "event.solved" })], [update("agent.closed", { id: t.id })]), { contractors });
      return withTicket(
        change(t, { status: "awaiting_approval", contractorId: undefined, slotId: undefined, visitOn: undefined, completionNote: undefined, rating: undefined, reopened: t.reopened + 1 },
          [event("tenant", { k: "event.reopened" })], [update("agent.reopened", { id: t.id })]),
        { contractors },
      );
    }

    case "profile.save":
    case "onboarding.complete": {
      const profile = { phone: need(command.phone, 30), lang: command.lang, contactBy: command.contactBy };
      return done({ residents: replace(state.residents, actor.id, command.type === "profile.save" ? profile : { ...profile, status: "active" }) });
    }

    case "request.send":
      return done({ requests: [{ id: `q${nextId()}`, residentId: actor.id, message: need(command.message, 1000), at: now, resolved: false }, ...state.requests] });

    // ---- manager: tickets
    case "ticket.acknowledge": {
      const t = ticketIn(command.ticketId, ["awaiting_approval"]);
      if (t.acknowledged) return state;
      return withTicket(change(t, { acknowledged: true }, [event("manager", { k: "event.acknowledged" })], [update("agent.acknowledged", { id: t.id })]));
    }

    case "ticket.offer": {
      const t = ticketIn(command.ticketId, ["awaiting_approval"]);
      if (!t.trade) return refuse("error.status");
      if (!t.acknowledged) return refuse("error.acknowledge");
      const pick = rankContractors(t, find(state.homes, t.homeId).at, state.contractors).candidates.find((c) => c.contractor.id === command.contractorId);
      if (!pick) return refuse("error.notEligible");
      return withTicket(change(t, { status: "offered", contractorId: pick.contractor.id }, [event("manager", { k: "event.offered", p: { name: pick.contractor.name } })]));
    }

    case "ticket.withdraw": {
      const t = ticketIn(command.ticketId, ["offered"]);
      return withTicket(change(t, { status: "awaiting_approval", contractorId: undefined }, [event("manager", { k: "event.withdrawn" })]));
    }

    case "ticket.urgency": {
      const t = ticketIn(command.ticketId, ["awaiting_approval"]);
      return withTicket(change(t, { urgency: command.urgency, acknowledged: true, why: { k: "whyUrgency.manager" } }, [event("manager", { k: "event.urgency", p: { urgency: { k: `urgency.${command.urgency}` } } })]));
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
      const taken = new Set(residents.map((r) => r.email.toLowerCase()));
      for (const row of command.rows) {
        if (checkRow(row, taken)) return refuse("error.import");
        taken.add(row.email.toLowerCase());
        const key = (h: Pick<Home, "street" | "number" | "city">) => fold(`${h.street}|${h.number}|${h.city}`);
        let home = homes.find((h) => key(h) === key(row));
        if (!home) {
          home = { id: `h${nextId()}`, street: row.street, number: row.number, postalCode: row.postalCode, city: row.city, at: placeOnMap(key(row)), rooms: defaultRooms(), assets: [] };
          homes.push(home);
        }
        const id = `r${nextId()}`;
        if (row.rentCents) leases.push({ id: `L-${nextId()}`, residentId: id, homeId: home.id, start: row.leaseStart, end: "", rentCents: row.rentCents, serviceCents: row.serviceCents ?? 0, depositCents: 0, dueDay: 1 });
        residents.push({ id, name: row.name, email: row.email, phone: row.phone, homeId: home.id, status: "imported", leaseStart: row.leaseStart, lang: "en", contactBy: "email" });
      }
      return done({ homes, residents, leases });
    }

    case "resident.invite": {
      const r = find(state.residents, command.residentId);
      if (r.status !== "imported" && r.status !== "invited") return refuse("error.status");
      return done({ residents: replace(state.residents, r.id, { status: "invited" }) });
    }
    case "resident.moveOut": {
      find(state.residents, command.residentId);
      const today = now.slice(0, 10);
      // The lease stops too, so the next rent run charges nothing after today.
      const leases = state.leases.map((l) => (l.residentId === command.residentId && (!l.end || l.end > today) ? { ...l, end: today } : l));
      return done({ residents: replace(state.residents, command.residentId, { status: "moved_out" }), leases });
    }

    case "home.save": {
      const h = command.home;
      find(state.homes, h.id);
      return done({ homes: replace(state.homes, h.id, { street: need(h.street, 80), number: need(h.number, 12), postalCode: need(h.postalCode, 12), city: need(h.city, 60) }) });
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
      const fields = { name: need(c.name, 80), trades: c.trades, gasCertified: c.gasCertified, roundTheClock: c.roundTheClock, hourlyRate: Math.round(c.hourlyRate) };
      if (c.id) {
        find(state.contractors, c.id);
        return done({ contractors: replace(state.contractors, c.id, fields) });
      }
      return done({
        contractors: [...state.contractors, {
          id: `c${nextId()}`, ...fields, base: placeOnMap(fields.name), planned: [], freeSlots: ["0-pm", "2-am", "3-pm"],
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
      const lines = command.lines.map((l) => ({ label: need(l.label, 60), cents: l.cents }));
      if (!lines.length || lines.length > 10 || lines.some((l) => !(Number.isInteger(l.cents) && l.cents > 0 && l.cents <= 10_000_000))) return refuse("error.amount");
      return done({ invoices: [{ id: `F-${3000 + nextId()}`, residentId: r.id, month: command.month, due: command.due, lines, status: "open", remindedAt: [] }, ...state.invoices] });
    }
    case "lease.save": {
      const l = command.lease;
      const old = l.id ? find(state.leases, l.id) : undefined;
      const r = find(state.residents, old?.residentId ?? l.residentId);
      if (!old && r.status === "moved_out") return refuse("error.status");
      if (!validDate(l.start) || (l.end && (!validDate(l.end) || l.end < l.start))) return refuse("error.dates");
      if (![l.rentCents, l.serviceCents, l.depositCents].every((c) => Number.isInteger(c) && c >= 0 && c <= 10_000_000) || !l.rentCents) return refuse("error.amount");
      if (!(Number.isInteger(l.dueDay) && l.dueDay >= 1 && l.dueDay <= 28)) return refuse("error.dueDay");
      // One lease at a time per renter, so nobody pays twice for the same month.
      const clash = state.leases.some((x) => x.id !== old?.id && x.residentId === r.id && leaseStatus(x, x.start) !== "ended" && (!x.end || x.end >= l.start) && (!l.end || l.end >= x.start));
      if (clash) return refuse("error.leaseOverlap");
      const saved: Lease = {
        id: old?.id ?? `L-${nextId()}`, residentId: r.id, homeId: old?.homeId ?? r.homeId, start: l.start, end: l.end,
        rentCents: l.rentCents, serviceCents: l.serviceCents, depositCents: l.depositCents, dueDay: l.dueDay,
      };
      return done({ leases: old ? replace(state.leases, saved.id, saved) : [saved, ...state.leases] });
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
        if (i.status === "paid") return refuse("error.status");
        if (!validDate(row.on) || row.on > new Date(Date.parse(now) + 864e5).toISOString().slice(0, 10)) return refuse("error.dates");
        if (!(Number.isInteger(row.cents) && row.cents > 0)) return refuse("error.amount");
        if (row.cents > balanceOf(i)) return refuse("error.tooMuch");
        invoices = replace(invoices, i.id, pay(i, { id: `p${nextId()}`, cents: row.cents, on: row.on, reference: clip(row.reference, 120), ...(row.bankId && { bankId: row.bankId }) }));
      }
      return invoices === state.invoices ? state : done({ invoices });
    }
    case "payment.remove": {
      const i = find(state.invoices, command.invoiceId);
      if (!i.payments?.some((p) => p.id === command.paymentId)) return refuse("error.notFound");
      return done({ invoices: replace(state.invoices, i.id, { payments: i.payments.filter((p) => p.id !== command.paymentId), status: i.status === "paid" ? "open" : i.status }) });
    }
    case "invoice.remind": {
      const i = find(state.invoices, command.invoiceId);
      if (i.status !== "open") return refuse(i.status === "disputed" ? "error.disputed" : "error.status");
      const last = i.remindedAt.at(-1);
      if (last && Date.parse(now) - Date.parse(last) < 3 * 864e5) return refuse("error.reminded");
      return done({ invoices: replace(state.invoices, i.id, { remindedAt: [...i.remindedAt, now] }) });
    }
    case "invoice.paid": {
      const i = find(state.invoices, command.invoiceId);
      return i.status === "open" ? done({ invoices: replace(state.invoices, i.id, pay(i, { id: `p${nextId()}`, cents: balanceOf(i), on: now.slice(0, 10), reference: "" })) }) : refuse("error.status");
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
      return done({ bills: replace(state.bills, b.id, { status: command.approved ? "approved" : "rejected" }) });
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
    case "request.resolve":
      return done({ requests: replace(state.requests, command.requestId, { resolved: command.resolved }) });
    case "settings.save": {
      const s = command.settings;
      return done({ settings: { orgName: need(s.orgName, 80), email: need(s.email, 120), phone: need(s.phone, 40), address: need(s.address, 160) } });
    }

    // ---- contractor
    // Weekly availability. A booked time stays taken until that job is finished.
    case "slots.save": {
      const booked = state.tickets.filter((t) => t.contractorId === actor.id && t.status === "accepted").map((t) => t.slotId);
      const freeSlots = SLOTS.map((s) => s.id).filter((id) => command.slots.includes(id) && !booked.includes(id));
      return done({ contractors: replace(state.contractors, actor.id, { freeSlots }) });
    }
    case "job.decline": {
      const t = ticketIn(command.ticketId, ["offered"]);
      return withTicket(change(t, { status: "awaiting_approval", contractorId: undefined, declinedBy: [...t.declinedBy, actor.id] }, [event("contractor", { k: "event.declined" })]));
    }
    case "job.accept": {
      const t = ticketIn(command.ticketId, ["offered"]);
      const contractor = find(state.contractors, actor.id);
      if (!bookableSlots(t, contractor).some((s) => s.id === command.slotId)) return refuse("error.slot");
      const contractors = replace(state.contractors, contractor.id, { freeSlots: contractor.freeSlots.filter((s) => s !== command.slotId) });
      const visitOn = nextVisit(command.slotId, now);
      const when = slotText(command.slotId, visitOn);
      return withTicket(
        change(t, { status: "accepted", slotId: command.slotId, visitOn }, [event("contractor", { k: "event.accepted", p: { when } })], [update("agent.booked", { name: contractor.name, when, id: t.id })]),
        { contractors },
      );
    }
    case "job.complete": {
      const t = ticketIn(command.ticketId, ["accepted"]);
      const note = need(command.note, 280);
      if (!(Number.isInteger(command.cents) && command.cents > 0 && command.cents <= 1_000_000)) return refuse("error.amount");
      const bill = { id: `b${nextId()}`, contractorId: actor.id, ticketId: t.id, reference: need(command.reference, 40), cents: command.cents, status: "review" as const, at: now };
      return withTicket(change(t, { status: "awaiting_tenant", completionNote: note }, [event("contractor", { k: "event.completed", p: { note } })], [update("agent.completed", { id: t.id, note })]), {
        bills: [bill, ...state.bills], contractors: release(t),
      });
    }
  }
}
