import { validDate } from "../csv";
import { clip, find, need, refuse, replace } from "../kit";
import { file } from "../papers";
import { balanceOf, chargeFor, fitInvoices, increaseChecks, invoicesOf, isOverdue, lateFeeFor, leaseStatus, ONLINE, openCharges, raise, rentAt, rentersOf, validIban } from "../rent";
import { addDays } from "../time";
import type { Invoice, Lease, Payment, State, Text } from "../types";
import { ticketTools } from "./ticket";
import { isAbout, type CommandAbout, type Tools } from "./tools";

/** Leases, rent, invoices, payments and the bills of contractors. */

type MoneyCommand = CommandAbout<"invoice" | "invoices" | "lease" | "rent" | "payment" | "payments" | "credit" | "bill">;
export const isMoney = isAbout("invoice", "invoices", "lease", "rent", "payment", "payments", "credit", "bill");

/** Paid in full closes the invoice. A question stays open until a person answers it. */
function pay(i: Invoice, payment: Payment): Partial<Invoice> {
  const payments = [...(i.payments ?? []), payment];
  const left = balanceOf({ ...i, payments });
  // Money that goes back to the renter opens the invoice again.
  return { payments, ...(i.status === "open" && left <= 0 && { status: "paid" as const }), ...(i.status === "paid" && i.payments && left > 0 && { status: "open" as const }) };
}

export function applyMoney(state: State, command: MoneyCommand, tools: Tools): State {
  const { now, today, nextId, done } = tools;
  switch (command.type) {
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
      const { withTicket, change, event } = ticketTools(state, tools);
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
    case "bill.correct": {
      const b = find(state.bills, command.billId);
      if (b.status !== "review" && b.status !== "rejected") return refuse("error.status");
      if (!(Number.isInteger(command.cents) && command.cents > 0 && command.cents <= 1_000_000)) return refuse("error.amount");
      return done({ bills: replace(state.bills, b.id, { cents: command.cents, reference: need(command.reference, 40), status: "review", reason: undefined, ...(command.file && { file: file(command.file) }) }) });
    }
  }
}
