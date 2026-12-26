import { addDays, dayOf, hourOf } from "./time";
import type { Home, Msg, Room, Slot, Text, Ticket } from "./types";

/** Lowercase, without accents so one pattern matches every spelling. The dotless i in names such as Yıldız becomes an i. */
export const fold = (s: string) =>
  s.replace(/İ/g, "i").toLowerCase().replace(/ı/g, "i").normalize("NFD").replace(/[\u0300-\u036f]/g, "");

export const SLOTS: Slot[] = [0, 1, 2, 3, 4].flatMap((day) => [
  { id: `${day}-am`, day, part: "am" as const },
  { id: `${day}-pm`, day, part: "pm" as const },
]);

/** Only offered for emergencies, to contractors with 24/7 service. */
export const NOW: Slot = { id: "now", day: 0, part: "now" };

const DAY = ["day.0", "day.1", "day.2", "day.3", "day.4"] as const;
export const dayText = (day: number): Msg => ({ k: DAY[day] ?? "day.0" });

/** The first day this weekly time comes round again. A time that already started today is next week. */
export function nextVisit(slotId: string, now: string, zone?: string): string {
  const day = dayOf(now, zone);
  if (slotId === NOW.id) return day;
  const slot = SLOTS.find((s) => s.id === slotId)!;
  const today = (new Date(day).getUTCDay() + 6) % 7; // Monday is 0
  let days = (slot.day - today + 7) % 7;
  if (days === 0 && hourOf(now, zone) >= (slot.part === "am" ? 9 : 13)) days = 7;
  return addDays(day, days);
}

export function slotText(id?: string, on?: string): Text {
  const slot = [NOW, ...SLOTS].find((s) => s.id === id);
  if (!slot) return "";
  if (slot.part === "now") return { k: "slot.now" };
  const p = { day: dayText(slot.day), time: slot.part === "am" ? "09:00–12:00" : "13:00–17:00" };
  return on ? { k: "slot.dated", p: { ...p, date: `#date:${on}` } } : { k: "slot.window", p };
}

export const addressOf = (h: Home) => `${h.street} ${h.number}`;
export const roomOf = (h: Home | undefined, id?: string): Room | undefined => h?.rooms.find((r) => r.id === id);
export const isOpen = (t: Ticket) => t.status !== "closed";
/** An emergency nobody took over yet, at whatever point the repair is. */
export const needsTakeover = (t: Ticket) => isOpen(t) && !t.acknowledged;
/** A person has the conversation and the renter wrote last. */
export const unanswered = (t: Ticket) => isOpen(t) && t.human && t.messages.findLast((m) => m.tone !== "update" && m.from !== "agent")?.from === "tenant";

/** The three states people see in lists; the detailed status explains who is next. */
export function phaseOf(t: Ticket): "open" | "in_progress" | "closed" {
  if (t.status === "closed") return "closed";
  return t.status === "intake" || t.status === "awaiting_approval" ? "open" : "in_progress";
}

/** Short and quick, to compare texts. Not a secret. */
export function hash(s: string) {
  let a = 0x811c9dc5, b = 0x1000193;
  for (let i = 0; i < s.length; i++) {
    a = Math.imul(a ^ s.charCodeAt(i), 0x01000193) >>> 0;
    b = Math.imul(b ^ s.charCodeAt(i), 0x5bd1e995) >>> 0;
  }
  return a.toString(36) + b.toString(36);
}

export const invoiceTotal = (i: { lines: { cents: number }[] }) => i.lines.reduce((sum, l) => sum + l.cents, 0);
export const ratingOf = (c: { ratingSum: number; ratingCount: number }) => (c.ratingCount ? c.ratingSum / c.ratingCount : null);
