import { dayText, SLOTS } from "./text";
import type { Contractor, Point, Text, Ticket } from "./types";

/**
 * Dispatch in two steps: hard rules decide who MAY do the job, a transparent
 * score suggests who fits best. A manager always makes the choice.
 * Learning from outcomes can come later, and only if it beats these rules.
 */

export const WEIGHTS = { travel: 35, nearby: 20, availability: 20, quality: 15, price: 10 } as const;
export type Factor = keyof typeof WEIGHTS;
export const FACTORS = Object.keys(WEIGHTS) as Factor[];

export type Candidate = {
  contractor: Contractor;
  score: number;
  minutes: number;
  parts: Record<Factor, number>;
  reasons: Text[];
};
export type Excluded = { contractor: Contractor; reason: Text };
export type Job = Pick<Ticket, "trade" | "urgency" | "needsGasCertificate" | "declinedBy">;

const km = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const travelMinutes = (a: Point, b: Point) => Math.round(4 + km(a, b) * 5);

/** Smoothed values, so three lucky visits do not beat a long record and newcomers start neutral. */
const smooth = (sum: number, count: number, prior: number, weight: number) => (sum + prior * weight) / (count + weight);
export const fixRate = (c: Contractor) => smooth(c.firstTimeFixes, c.visits, 0.85, 20);
export const smoothRating = (c: Contractor) => smooth(c.ratingSum, c.ratingCount, 4, 10);

const clamp = (n: number) => Math.min(1, Math.max(0, n));

/** Fixing it the first time counts most; the tenant's rating is the smaller part. */
export const quality = (c: Contractor) => 0.7 * clamp((fixRate(c) - 0.7) / 0.25) + 0.3 * clamp((smoothRating(c) - 3) / 2);

function exclusion(c: Contractor, job: Job): Text | null {
  if (c.archived) return { k: "why.archived" };
  if (!job.trade || !c.trades.includes(job.trade)) return { k: "why.trade", p: { trade: { k: `trade.${job.trade ?? "general"}` } } };
  if (job.needsGasCertificate && !c.gasCertified) return { k: "why.gas" };
  if (job.urgency === "emergency" && !c.roundTheClock) return { k: "why.clock" };
  if (job.declinedBy.includes(c.id)) return { k: "why.declined" };
  if (job.urgency !== "emergency" && c.freeSlots.length === 0) return { k: "why.full" };
  return null;
}

export function rankContractors(job: Job, at: Point, contractors: Contractor[]) {
  const excluded: Excluded[] = [];
  const candidates: Candidate[] = [];

  for (const c of contractors) {
    const reason = exclusion(c, job);
    if (reason) {
      if (!c.archived) excluded.push({ contractor: c, reason });
      continue;
    }

    const emergency = job.urgency === "emergency";
    const freeDays = new Set(SLOTS.filter((s) => c.freeSlots.includes(s.id)).map((s) => s.day));
    const nearbyVisit = emergency ? undefined : c.planned.find((p) => freeDays.has(p.day) && km(p.at, at) <= 1);
    const minutes = travelMinutes(nearbyVisit?.at ?? c.base, at);
    const firstDay = emergency ? 0 : Math.min(...freeDays);

    const share: Record<Factor, number> = {
      travel: clamp(1 - (minutes - 4) / 26),
      nearby: nearbyVisit ? 1 : 0,
      availability: clamp(1 - firstDay / 5),
      quality: quality(c),
      price: clamp(1 - (c.hourlyRate - 45) / 50),
    };
    const parts = Object.fromEntries(FACTORS.map((k) => [k, Math.round(share[k] * WEIGHTS[k])])) as Record<Factor, number>;

    candidates.push({
      contractor: c,
      minutes,
      parts,
      score: FACTORS.reduce((sum, k) => sum + parts[k], 0),
      reasons: [
        nearbyVisit
          ? { k: "reason.nearby", p: { day: dayText(nearbyVisit.day), min: minutes } }
          : emergency
            ? { k: "reason.now", p: { min: minutes } }
            : { k: "reason.base", p: { min: minutes, day: dayText(firstDay) } },
        c.visits < 10
          ? { k: "reason.new", p: { visits: c.visits } }
          : { k: "reason.fixed", p: { rate: Math.round((c.firstTimeFixes / c.visits) * 100), visits: c.visits } },
        { k: "reason.price", p: { rate: c.hourlyRate } },
      ],
    });
  }

  candidates.sort((a, b) => b.score - a.score || a.contractor.id.localeCompare(b.contractor.id));
  return { candidates, excluded };
}
