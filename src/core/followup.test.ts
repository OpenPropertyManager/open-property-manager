import { describe, expect, it } from "vitest";
import { viewFor } from "./access";
import { rankContractors } from "./dispatch";
import { figures, related, stalled } from "./followup";
import { overview } from "./overview";
import { initialState } from "./seed";
import type { Actor, Command, State } from "./types";
import { apply } from "./workflow";

const NOW = "2027-01-13T10:00:00.000Z"; // a Wednesday
const later = (hours: number) => new Date(Date.parse(NOW) + hours * 3_600_000).toISOString();
const manager: Actor = { role: "manager", id: "m1" };
const noor: Actor = { role: "tenant", id: "r1" };
const plumber: Actor = { role: "contractor", id: "c1" };
const start = (): State => ({ ...initialState(new Date(NOW)), tickets: [] });
const go = (s: State, actor: Actor, now: string, ...commands: Command[]) => commands.reduce((x, c) => apply(x, c, { actor, now }), s);
const ID = "T-101";
const log = (homeId = "h1"): Command => ({ type: "ticket.log", homeId, description: "Tap drips", trade: "plumbing", urgency: "routine", roomId: "kitchen" });
const offered = () => go(start(), manager, NOW, log(), { type: "ticket.offer", ticketId: ID, contractorId: "c1" });
const booked = () => go(offered(), plumber, later(2), { type: "job.accept", ticketId: ID, slotId: "4-am" });
const done = () => go(booked(), plumber, later(50), { type: "job.complete", ticketId: ID, note: "New washer", cents: 0, reference: "" });
const t = (s: State) => s.tickets.find((x) => x.id === ID)!;

describe("a repair that stands still", () => {
  it("is noticed when the contractor, the visit or the renter leaves it hanging", () => {
    expect(stalled(t(offered()), later(23))).toBeNull();
    expect(stalled(t(offered()), later(25))).toBe("stall.offer");
    expect(stalled({ ...t(offered()), urgency: "emergency" }, later(2))).toBe("stall.offer");
    expect(t(booked()).visitOn).toBe("2027-01-15");
    expect(stalled(t(booked()), "2027-01-15T22:00:00.000Z")).toBeNull(); // still the day itself
    expect(stalled(t(booked()), "2027-01-15T23:30:00.000Z")).toBe("stall.visit"); // past midnight in Amsterdam
    expect(stalled(t(done()), later(50 + 6 * 24))).toBeNull();
    expect(stalled(t(done()), later(51 + 7 * 24))).toBe("stall.renter");
    expect(stalled(t(go(done(), noor, later(51), { type: "ticket.verify", ticketId: ID, solved: true })), later(900))).toBeNull();
    expect(overview(offered(), "2027-01-15", later(48)).stalled).toBe(1);
  });
});

describe("related repairs", () => {
  it("shows what happened in this home, and the same trade in the same building", () => {
    let s = start();
    const [one] = s.homes;
    s = { ...s, homes: [...s.homes, { ...one, id: "x1", number: "42C" }, { ...one, id: "x2", number: "142" }] };
    expect(one.number).toMatch(/^42/);
    s = go(s, manager, NOW, log("h1"), log("x1"), log("x2"), { ...log("x1"), trade: "electrical" } as Command, log("h1"));
    const found = related(s, s.tickets.find((x) => x.id === ID)!, NOW);
    expect(found.home.map((x) => x.id)).toEqual(["T-105"]);
    expect(found.building.map((x) => x.id)).toEqual(["T-102"]);
  });
});

describe("figures", () => {
  it("counts from the report, and takes the middle", () => {
    const solved = go(done(), noor, later(60), { type: "ticket.verify", ticketId: ID, solved: true });
    expect(figures(solved, later(70))).toEqual({ takenOver: null, booked: { minutes: 120, n: 1 }, solved: { minutes: 3600, n: 1 }, firstTime: 1, byRenter: 1 });
    expect(figures(solved, later(24 * 100)).solved).toBeNull();
    // Opened again and still open: not solved.
    expect(figures(go(solved, manager, later(80), { type: "ticket.reopen", ticketId: ID }), later(81)).solved).toBeNull();
    const danger = go(start(), noor, NOW, { type: "ticket.start", text: "I smell gas" });
    expect(figures(go(danger, manager, later(0.25), { type: "ticket.acknowledge", ticketId: ID }), later(1)).takenOver).toEqual({ minutes: 15, n: 1 });
  });
});

describe("the demo", () => {
  it("has a history that fits, whatever day it is opened", () => {
    for (let i = 0; i < 7; i++) {
      const now = later(24 * i);
      const s = initialState(new Date(now));
      expect(figures(s, now)).toMatchObject({ booked: { n: 4 }, solved: { n: 3 }, firstTime: 3, byRenter: 3 });
      expect(s.tickets.map((x) => stalled(x, now)).filter(Boolean)).toEqual([]);
      for (const x of s.tickets) expect(x.events.map((e) => e.at)).toEqual(x.events.map((e) => e.at).sort());
      for (const b of s.bills) expect(b.at > s.tickets.find((x) => x.id === b.ticketId)!.events.at(-2)!.at).toBe(true);
    }
  });
});

describe("a gas certificate", () => {
  const boiler = { trade: "heating", urgency: "routine", needsGasCertificate: true, declinedBy: [] } as const;
  const save = (gasUntil?: string): Command => ({ type: "contractor.save", contractor: { id: "c6", name: "Bakker Climate", trades: ["heating"], gasCertified: true, gasUntil, roundTheClock: false, hourlyRate: 70 } });
  it("counts through its last day, and is refused after that", () => {
    const rank = (until?: string) => { const s = go(start(), manager, NOW, save(until)); return rankContractors({ ...boiler, declinedBy: [] }, undefined, s.contractors, NOW); };
    expect(rank().candidates.map((c) => c.contractor.id)).toContain("c6");
    expect(rank("2027-01-13").candidates.map((c) => c.contractor.id)).toContain("c6");
    expect(rank("2027-01-12").excluded).toContainEqual(expect.objectContaining({ reason: { k: "why.gasExpired", p: { date: "#date:2027-01-12" } } }));
    expect(() => go(start(), manager, NOW, save("soon"))).toThrow();
    expect(overview(go(start(), manager, NOW, save("2027-02-01")), "2027-01-13").certificates).toBe(1);
  });
});

describe("the emergency contacts", () => {
  it("shows the number to renters, and the backup address only to managers", () => {
    const s = go(start(), manager, NOW, { type: "settings.save", settings: { ...start().settings, emergencyPhone: "06 1234", backupEmail: "backup@example.com" } });
    expect(viewFor(s, manager).settings.backupEmail).toBe("backup@example.com");
    for (const who of [noor, plumber, { role: "owner", id: "o1" } as Actor]) expect(viewFor(s, who).settings).toMatchObject({ emergencyPhone: "06 1234", backupEmail: undefined });
    expect(() => go(s, manager, NOW, { type: "settings.save", settings: { ...s.settings, backupEmail: "nobody" } })).toThrow();
  });
});

it("tells the renter why a visit moved", () => {
  const s = go(booked(), plumber, later(3), { type: "job.reschedule", ticketId: ID, slotId: "2-am", reason: "A part has to be ordered." });
  expect(t(s).messages.at(-1)!.text).toMatchObject({ k: "agent.movedWhy", p: { reason: "A part has to be ordered." } });
  expect(t(s).events.at(-1)!.text).toMatchObject({ k: "event.movedWhy" });
});
