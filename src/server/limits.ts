/**
 * Spending limits for the language model. Counted in memory, so they reset on a
 * restart and count per server instance: always set a spending limit at the AI
 * provider as well. Over the limit, people get the scripted agent, not an error.
 */
const number = (name: string, fallback: number) => {
  const n = Number(process.env[name]);
  return process.env[name] && Number.isFinite(n) && n >= 0 ? n : fallback;
};

const WINDOW = 10 * 60_000;
const visitors = new Map<string, number[]>();
let day = "";
let today = 0;

export function mayUseModel(visitor: string, now = Date.now()): boolean {
  const date = new Date(now).toISOString().slice(0, 10);
  if (date !== day) {
    day = date;
    today = 0;
    visitors.clear();
  }
  if (today >= number("AI_DAILY_LIMIT", 300)) return false;
  const recent = (visitors.get(visitor) ?? []).filter((t) => now - t < WINDOW);
  if (recent.length >= number("AI_VISITOR_LIMIT", 20)) return false;
  visitors.set(visitor, [...recent, now]);
  today++;
  return true;
}
