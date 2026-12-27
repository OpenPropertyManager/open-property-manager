/** Counts per name, and forgets after a while. In memory, so per server and until a restart. */
function counter(windowMs: number) {
  const seen = new Map<string, { n: number; until: number }>();
  return (name: string, add: number, now: number) => {
    if (seen.size > 5000) for (const [k, v] of seen) if (v.until <= now) seen.delete(k);
    let c = seen.get(name);
    if (!c || c.until <= now) seen.set(name, (c = { n: 0, until: now + windowMs }));
    return (c.n += add);
  };
}

/** Far more than anyone needs, so one account can't fill the database. Managers have no limit. */
const ACTIONS = 500;
const PHOTOS = 40;
const actions = counter(864e5);
const photos = counter(864e5);
export const mayAct = (person: string, photo: boolean, now = Date.now()) => actions(person, 1, now) <= ACTIONS && (!photo || photos(person, 1, now) <= PHOTOS);

/** Wrong passwords for one address, wherever they come from. The limit per visitor is in auth.ts. */
const WRONG = 20;
const wrong = counter(15 * 60_000);
export const maySignIn = (email: string, now = Date.now()) => wrong(email, 0, now) < WRONG;
export const signInFailed = (email: string, now = Date.now()) => void wrong(email, 1, now);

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
let told = "";

export function mayUseModel(visitor: string, now = Date.now()): boolean {
  const date = new Date(now).toISOString().slice(0, 10);
  if (date !== day) {
    day = date;
    today = 0;
    visitors.clear();
  }
  if (today >= number("AI_DAILY_LIMIT", 300)) {
    if (told !== date) console.warn(`AI model: daily limit reached (AI_DAILY_LIMIT), ${date}`);
    told = date;
    return false;
  }
  const recent = (visitors.get(visitor) ?? []).filter((t) => now - t < WINDOW);
  if (recent.length >= number("AI_VISITOR_LIMIT", 20)) return false;
  visitors.set(visitor, [...recent, now]);
  today++;
  return true;
}
