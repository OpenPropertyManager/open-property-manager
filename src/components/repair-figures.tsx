"use client";

import { CalendarCheck, CircleCheck, Siren, Wrench } from "lucide-react";
import { useApp } from "@/client/app";
import { StatCard } from "@/components/bits";
import { figures, type Middle } from "@/core/followup";

/** Is it going better than last quarter? Counted from the history of each repair. */
export function RepairFigures() {
  const { t, state } = useApp();
  const f = figures(state, new Date().toISOString());
  const time = (m: Middle) => !m ? "–" : m.minutes < 120 ? t("fig.minutes", { n: m.minutes }) : m.minutes < 48 * 60 ? t("fig.hours", { n: Math.round(m.minutes / 60) }) : t("fig.days", { n: Math.round(m.minutes / 1440) });
  const sub = (m: Middle) => (m ? t("fig.half", { n: m.n }) : t("fig.none"));
  return (
    <section aria-labelledby="figures" className="space-y-3">
      <h2 id="figures" className="text-lg font-semibold">{t("fig.title")}</h2>
      <div className="grid grid-cols-2 gap-4 max-md:gap-2 @4xl/main:grid-cols-4">
        <StatCard title={t("fig.takenOver")} value={time(f.takenOver)} sub={sub(f.takenOver)} icon={Siren} />
        <StatCard title={t("fig.booked")} value={time(f.booked)} sub={sub(f.booked)} icon={CalendarCheck} />
        <StatCard title={t("fig.solved")} value={time(f.solved)} sub={sub(f.solved)} icon={CircleCheck} />
        <StatCard title={t("fig.firstTime")} value={f.solved ? `${Math.round((f.firstTime / f.solved.n) * 100)}%` : "–"} sub={f.solved ? t("fig.byRenter", { n: f.byRenter, of: f.solved.n }) : t("fig.none")} icon={Wrench} />
      </div>
    </section>
  );
}
