import type { Key } from "@/i18n/catalog";
import { fold } from "./text";
import { dayOf, daysBetween } from "./time";
import type { Home, State, Ticket } from "./types";

/** What keeps a repair moving after it was sent: who is late, what belongs together, and how long it all takes. */

const HOUR = 3_600_000;
const is = (keys: Key[]) => (e: Ticket["events"][number]) => typeof e.text !== "string" && keys.includes(e.text.k);
const REPORTED = is(["event.sent", "event.logged", "event.rule"]);

/** Why a repair stands still, when somebody else had to do something. What waits for a manager is already in the overview. */
export function stalled(t: Ticket, now: string, zone?: string): Extract<Key, `stall.${string}`> | null {
  const since = (key: Key) => { const at = t.events.findLast(is([key]))?.at; return at ? Date.parse(now) - Date.parse(at) : 0; };
  if (t.status === "offered" && since("event.offered") > (t.urgency === "emergency" ? 1 : 24) * HOUR) return "stall.offer";
  if (t.status === "accepted" && t.visitOn && t.visitOn < dayOf(now, zone)) return "stall.visit";
  if (t.status === "awaiting_tenant" && since("event.completed") > 7 * 24 * HOUR) return "stall.renter";
  return null;
}

/** 12A and 12B are doors of number 12. */
const building = (h: Home) => `${fold(h.street)}|${h.number.match(/^\d+/)?.[0] ?? h.number}|${fold(h.city)}`;

/** Other repairs a manager wants to know about first: earlier ones in this home, and the same kind of problem elsewhere in the building. */
export function related(state: Pick<State, "tickets" | "homes">, ticket: Ticket, now: string): { home: Ticket[]; building: Ticket[] } {
  const place = state.homes.find((h) => h.id === ticket.homeId);
  const others = state.tickets.filter((t) => t.id !== ticket.id && t.trade && t.status !== "intake" && daysBetween(dayOf(t.updatedAt), dayOf(now)) <= 365);
  const neighbours = new Set(place ? state.homes.filter((h) => h.id !== place.id && building(h) === building(place)).map((h) => h.id) : []);
  return {
    home: others.filter((t) => t.homeId === ticket.homeId),
    building: others.filter((t) => neighbours.has(t.homeId) && t.trade === ticket.trade && Math.abs(Date.parse(t.createdAt) - Date.parse(ticket.createdAt)) <= 14 * 24 * HOUR),
  };
}

export type Middle = { minutes: number; n: number } | null;
/** The middle value: one repair that took months does not hide how the others went. */
function middle(values: number[]): Middle {
  if (!values.length) return null;
  const v = [...values].sort((a, b) => a - b);
  const half = Math.floor(v.length / 2);
  return { minutes: Math.round((v.length % 2 ? v[half] : (v[half - 1] + v[half]) / 2) / 60_000), n: v.length };
}

/** How repairs went that were reported in the last days. Every number comes from the history of a repair. */
export function figures(state: Pick<State, "tickets">, now: string, days = 90) {
  const from = Date.parse(now) - days * 24 * HOUR;
  const list = state.tickets.flatMap((t) => { const at = t.trade && t.events.find(REPORTED)?.at; return at && Date.parse(at) >= from ? [{ t, at: Date.parse(at) }] : []; });
  const until = (key: Key, some = list) => middle(some.flatMap(({ t, at }) => { const then = t.events.find(is([key]))?.at; return then ? [Date.parse(then) - at] : []; }));
  // The last word counts: solved, then opened again and still open, is not solved.
  const solved = list.filter(({ t }) => t.status === "closed" && t.events.some(is(["event.solved"])));
  return {
    takenOver: until("event.acknowledged", list.filter(({ t }) => t.events.some(is(["event.rule"])))),
    booked: until("event.accepted"),
    solved: middle(solved.map(({ t, at }) => Date.parse(t.events.findLast(is(["event.solved"]))!.at) - at)),
    firstTime: solved.filter(({ t }) => t.reopened === 0).length,
    byRenter: solved.filter(({ t }) => t.events.findLast(is(["event.solved"]))?.by === "tenant").length,
  };
}
