/** Days as people see them on the wall, not as the server counts them. */
export const DEFAULT_ZONE = "Europe/Amsterdam";

const formats = new Map<string, Intl.DateTimeFormat>();
function formatIn(zone: string) {
  let f = formats.get(zone);
  if (!f) formats.set(zone, (f = new Intl.DateTimeFormat("en-GB", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" })));
  return f;
}
function parts(iso: string, zone: string) {
  const all = Object.fromEntries(formatIn(zone).formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
  return { day: `${all.year}-${all.month}-${all.day}`, hour: Number(all.hour) };
}

/** The calendar day (YYYY-MM-DD) and the hour of a moment, in the time zone of the organisation. */
export const dayOf = (iso: string, zone = DEFAULT_ZONE) => parts(iso, zone).day;
export const hourOf = (iso: string, zone = DEFAULT_ZONE) => parts(iso, zone).hour;

export function validZone(zone: string): boolean {
  try { return Boolean(new Intl.DateTimeFormat("en", { timeZone: zone })); } catch { return false; }
}

export const addDays = (day: string, n: number) => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);
/** Days from one day to another. */
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 864e5);
