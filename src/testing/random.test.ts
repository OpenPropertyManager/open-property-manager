import { describe, expect, it } from "vitest";
import { attention } from "@/client/attention";
import { isKey, LANGS, say as print } from "@/i18n/catalog";
import { fileIds, viewFor } from "@/core/access";
import { figures, related, stalled } from "@/core/followup";
import { WorkflowError } from "@/core/kit";
import { ledger } from "@/core/ledger";
import { noticesFor } from "@/core/notices";
import { overview, rentByMonth } from "@/core/overview";
import { statementsDue } from "@/core/owners";
import { balanceOf, rentersOf } from "@/core/rent";
import { dice, next, SHAPES } from "./robot";
import { initialState } from "@/core/seed";
import { invoiceTotal } from "@/core/text";
import { dayOf } from "@/core/time";
import type { Actor, State } from "@/core/types";
import { apply } from "@/core/workflow";

/**
 * A robot that presses random buttons as all four roles. It knows every command,
 * because it reads the same list the server checks. After each step some things
 * must hold, whatever happened before. A failing run prints its number: that
 * number gives the same run again.
 */

const RUNS = Number(process.env.RANDOM_RUNS ?? 40);
const STEPS = 300;
const START = "2027-01-13T10:00:00.000Z";

const unique = (what: string, list: { id: string }[]) => expect(new Set(list.map((x) => x.id)).size, `${what} have different numbers`).toBe(list.length);

function check(s: State, now: string) {
  const today = dayOf(now, s.settings.timeZone);
  for (const k of ["homes", "residents", "contractors", "tickets", "leases", "invoices", "bills", "entries", "requests", "owners", "statements", "tasks", "documents", "templates", "inspections", "settlements"] as const) unique(k, s[k]);
  const homes = new Set(s.homes.map((h) => h.id)), people = new Set(s.residents.map((r) => r.id)), workers = new Map(s.contractors.map((c) => [c.id, c]));

  // Repairs
  const taken = new Set<string>();
  for (const t of s.tickets) {
    expect(homes.has(t.homeId), `${t.id} has a home`).toBe(true);
    expect(!t.residentId || people.has(t.residentId), `${t.id} has a renter`).toBe(true);
    const busy = ["offered", "accepted", "awaiting_tenant"].includes(t.status);
    if (busy) expect(workers.has(t.contractorId!), `${t.id} is ${t.status} by someone`).toBe(true);
    if (t.status === "awaiting_approval" || t.status === "intake") expect([t.contractorId, t.slotId, t.visitOn], `${t.id} waits, so nobody is coming`).toEqual([undefined, undefined, undefined]);
    if (t.status === "accepted") {
      expect(t.visitOn, `${t.id} has a day`).toMatch(/^\d{4}-\d\d-\d\d$/);
      if (t.slotId !== "now") {
        const slot = `${t.contractorId} ${t.slotId}`;
        expect(taken.has(slot), `${slot} is booked once`).toBe(false);
        taken.add(slot);
        expect(workers.get(t.contractorId!)!.freeSlots, `${slot} is no longer free`).not.toContain(t.slotId);
      }
    }
    if (t.status !== "intake") expect(t.draft, `${t.id} was sent`).toBeNull();
    expect(new Set(t.messages.map((m) => m.id)).size, `${t.id} messages have different numbers`).toBe(t.messages.length);
  }
  for (const c of s.contractors) {
    expect(new Set(c.freeSlots).size, `${c.id} free times are listed once`).toBe(c.freeSlots.length);
    expect(c.firstTimeFixes).toBeLessThanOrEqual(c.visits);
  }

  // Money
  for (const i of s.invoices) {
    for (const n of [invoiceTotal(i), balanceOf(i)]) expect(Number.isSafeInteger(n), `${i.id} is in whole cents`).toBe(true);
    expect(invoiceTotal(i), `${i.id} is never below zero`).toBeGreaterThanOrEqual(0);
    if (i.status === "open") expect(balanceOf(i), `${i.id} is open, so there is something to pay`).toBeGreaterThan(0);
    if (i.status === "paid") expect(balanceOf(i), `${i.id} is paid, so nothing is left`).toBeLessThanOrEqual(0);
  }
  // Money that was moved from one invoice to another cancels out.
  const moved = s.invoices.flatMap((i) => (i.payments ?? []).filter((p) => p.moved));
  expect(moved.reduce((sum, p) => sum + p.cents, 0), "moved money cancels out").toBe(0);
  // One rent per lease per month.
  const months = s.invoices.filter((i) => i.leaseId && !i.kind && i.status !== "cancelled").map((i) => `${i.leaseId} ${i.month}`);
  expect(new Set(months).size, "a month is charged once").toBe(months.length);
  for (const l of s.leases) {
    expect(homes.has(l.homeId) && rentersOf(l).every((id) => people.has(id)), `${l.id} has a home and renters`).toBe(true);
    expect(new Set(rentersOf(l)).size).toBe(rentersOf(l).length);
  }
  // An owner never gets the same money twice.
  for (const o of s.owners) {
    const lines = s.statements.filter((x) => x.ownerId === o.id).flatMap((x) => x.lines).filter((l) => l.kind === "cost").map((l) => l.ref);
    expect(new Set(lines).size, `${o.id} pays a repair once`).toBe(lines.length);
  }

  // Everything the screens calculate
  overview(s, today, now); rentByMonth(s, today); figures(s, now); statementsDue(s, today); ledger(s, "2026-01-01", "2028-01-01");
  for (const t of s.tickets) { stalled(t, now, s.settings.timeZone); related(s, t, now); }
}

/** What each role can see, in one piece of text, must not hold anything that belongs to someone else. */
function checkViews(s: State, today: string) {
  const actors: Actor[] = [...s.residents.map((r) => ({ role: "tenant" as const, id: r.id })), ...s.contractors.map((c) => ({ role: "contractor" as const, id: c.id })), ...s.owners.map((o) => ({ role: "owner" as const, id: o.id }))];
  for (const actor of actors) {
    const v = viewFor(s, actor), text = JSON.stringify(v), who = `${actor.role} ${actor.id}`;
    attention(v, actor, today); fileIds(v);
    for (const r of v.residents) if (r.id !== actor.id) expect(r.email, `${who} does not see the email of ${r.id}`).toBe("");
    if (s.settings.backupEmail) expect(v.settings.backupEmail, who).toBeUndefined();
    expect(text, who).not.toMatch(/"bankId":|"undone":\[/);
    if (actor.role !== "owner") expect(v.owners.length + v.statements.length + v.tasks.length, `${who} sees nothing of owners`).toBe(0);
    if (actor.role !== "contractor") expect(v.bills.length, `${who} sees no bills`).toBe(0);
    if (actor.role === "contractor") expect(v.invoices.length + v.leases.length + v.documents.length, `${who} sees no rent`).toBe(0);
    for (const t of v.tickets) if (actor.role === "tenant") expect(t.residentId, who).toBe(actor.id); else if (actor.role === "contractor") expect(t.contractorId, who).toBe(actor.id);
  }
}

/** Every text in the data can be printed in every language, with all its blanks filled in. */
function checkTexts(value: unknown, path = ""): void {
  if (Array.isArray(value)) return value.forEach((x, i) => checkTexts(x, `${path}[${i}]`));
  if (!value || typeof value !== "object") return;
  const k = (value as { k?: unknown }).k;
  if (typeof k === "string" && !path.endsWith(".p")) {
    if (/^tpl\..*\.body$/.test(k)) return; // filled in from the lease later
    if (!isKey(k)) throw new Error(`No text for ${k} (${path})`);
    const filled = Object.fromEntries(Object.keys((value as { p?: object }).p ?? {}).map((x) => [x, "x"]));
    for (const { id } of LANGS) expect(print({ k, p: filled }, id), `${k} has all its blanks filled in (${path})`).toMatch(/^[^{}]+$/);
    return;
  }
  for (const [key, x] of Object.entries(value)) checkTexts(x, `${path}.${key}`);
}

function freeze<T>(x: T): T {
  if (x && typeof x === "object" && !Object.isFrozen(x)) { Object.freeze(x); Object.values(x).forEach(freeze); }
  return x;
}

describe("whatever people press, in whatever order", () => {
  const reached = new Map<string, number>();
  for (let run = 1; run <= RUNS; run++)
    it(`run ${run}`, () => {
      const d = dice(run);
      let clock = Date.parse(START);
      let s = freeze(initialState(new Date(clock)));
      const log: string[] = [];
      try {
        for (let step = 0; step < STEPS; step++) {
          if (d.chance(0.2)) clock += Math.floor(d.next() * 4 * 864e5);
          const now = new Date(clock).toISOString();
          const today = dayOf(now, s.settings.timeZone);
          const { actor, command } = next(d, s, today);
          log.push(`${actor.role} ${actor.id} ${JSON.stringify(command)}`);
          let after: State;
          try { after = apply(s, command, { actor, now }); } catch (e) { if (e instanceof WorkflowError) { log.pop(); continue; } throw e; }
          reached.set(command.type, (reached.get(command.type) ?? 0) + 1);
          if (after === s) continue;
          for (const n of noticesFor(s, after)) checkTexts([n.subject, n.body]);
          s = freeze(after);
          check(s, now);
          if (step % 25 === 0) { checkViews(s, today); checkTexts(s); }
        }
      } catch (e) {
        throw new Error(`Run ${run} failed after:\n${log.slice(-6).join("\n")}\n\n${(e as Error).message}`, { cause: e });
      }
    });

  it("reached every command", () => {
    if (RUNS < 40) return;
    expect(SHAPES.map((o) => (o.shape.type as unknown as { def: { values: string[] } }).def.values[0]).filter((x) => !reached.has(x))).toEqual([]);
  });
});
