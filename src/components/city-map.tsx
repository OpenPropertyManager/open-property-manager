"use client";

import { useApp } from "@/client/app";
import type { Candidate } from "@/core/dispatch";
import type { Home, Point } from "@/core/types";
import { cn } from "@/lib/utils";

const S = 50; // pixels per kilometre

/** Abstract map of the fictional city: canals, the home and the suitable contractors. */
export function CityMap({ home, candidates, selected }: { home: Home; candidates: Candidate[]; selected?: string }) {
  const { t } = useApp();
  if (!home.at) return null;
  const base = (c: Candidate): Point => c.contractor.base ?? home.at!;
  const h = { x: home.at.x * S, y: home.at.y * S };
  return (
    <svg viewBox="0 0 400 235" className="w-full rounded-lg border bg-background" role="img" aria-label={t("assign.map", { n: candidates.length })}>
      <g fill="none" strokeLinecap="round" className="stroke-muted">
        <path d="M-10 150 C80 120 110 60 200 60 S330 120 410 95" strokeWidth="11" />
        <path d="M-10 195 C90 175 140 105 210 105 S320 170 410 150" strokeWidth="8" />
        <path d="M150 -10 C165 60 250 130 262 245" strokeWidth="7" />
      </g>
      {candidates.map((c) => {
        const active = c.contractor.id === selected;
        const x = base(c).x * S;
        const y = base(c).y * S;
        return (
          <g key={c.contractor.id}>
            <line x1={x} y1={y} x2={h.x} y2={h.y} className={active ? "stroke-primary" : "stroke-muted-foreground/60"} strokeWidth={active ? 3 : 1.5} strokeDasharray={active ? undefined : "4 5"} />
            <circle cx={x} cy={y} r={active ? 8 : 6} className={cn("stroke-card", active ? "fill-primary" : "fill-muted-foreground")} strokeWidth="2" />
            <text x={x} y={y < h.y ? y - 13 : y + 21} textAnchor={x > 330 ? "end" : x < 70 ? "start" : "middle"} fontSize="12" className="fill-foreground stroke-background font-semibold" strokeWidth="4" paintOrder="stroke">{c.contractor.name}</text>
          </g>
        );
      })}
      <rect x={h.x - 19} y={h.y - 12} width="38" height="24" rx="6" className="fill-secondary stroke-card" strokeWidth="2" />
      <text x={h.x} y={h.y + 5} textAnchor="middle" fontSize="13" className="fill-secondary-foreground font-semibold">{home.number}</text>
    </svg>
  );
}
