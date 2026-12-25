"use client";

import { useApp } from "@/client/app";
import type { Home } from "@/core/types";
import { cn } from "@/lib/utils";

/** Schematic plan. With `onPick` every room is a button, reachable by keyboard. */
export function FloorPlan({ home, selected, onPick, showAssets = true, className }: { home: Home; selected?: string; onPick?: (roomId: string) => void; showAssets?: boolean; className?: string }) {
  const { say, t } = useApp();
  return (
    <svg viewBox="0 0 100 70" className={cn("w-full rounded-lg bg-background", className)} role={onPick ? "group" : "img"} aria-label={t("plan.aria", { n: home.rooms.length })}>
      {home.rooms.map((r) => {
        const active = r.id === selected;
        const name = say(r.name);
        const assets = showAssets ? home.assets.filter((a) => a.roomId === r.id) : [];
        const narrow = r.w < 20;
        const label = { x: r.x + r.w / 2, y: r.y + r.h / 2 - (assets.length ? 3 : 0) };
        return (
          <g
            key={r.id}
            {...(onPick && {
              role: "button", tabIndex: 0, "aria-pressed": active, className: "group cursor-pointer outline-none",
              onClick: () => onPick(r.id),
              onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPick(r.id); } },
            })}
          >
            <rect x={r.x} y={r.y} width={r.w} height={r.h} strokeWidth="0.7" className={cn("fill-card stroke-secondary/60 transition-colors dark:stroke-muted-foreground", active && "fill-primary/15 stroke-primary", onPick && "group-hover:fill-accent group-focus-visible:fill-accent group-focus-visible:stroke-ring")} />
            <text x={label.x} y={label.y} textAnchor="middle" dominantBaseline="middle" fontSize={narrow ? 2.9 : 3.6} className="fill-foreground font-medium">{name}</text>
            {assets.map((a, i) => (
              <g key={a.id}>
                <circle cx={r.x + r.w / 2 - ((assets.length - 1) * 5) / 2 + i * 5} cy={label.y + 6} r="1.7" className="fill-primary"><title>{say(a.name)}</title></circle>
                <text x={r.x + r.w / 2 - ((assets.length - 1) * 5) / 2 + i * 5} y={label.y + 6.1} textAnchor="middle" dominantBaseline="middle" fontSize="2.3" className="fill-primary-foreground font-semibold" aria-hidden>{home.assets.indexOf(a) + 1}</text>
              </g>
            ))}
          </g>
        );
      })}
    </svg>
  );
}

export function AssetList({ home, action }: { home: Home; action?: (id: string) => React.ReactNode }) {
  const { say, t } = useApp();
  if (!home.assets.length) return <p className="text-sm text-muted-foreground">{t("plan.noAssets")}</p>;
  return (
    <ul className="space-y-3">
      {home.assets.map((a, i) => (
        <li key={a.id} className="flex items-start gap-3 text-sm">
          <span aria-hidden className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">{i + 1}</span>
          <span className="min-w-0 flex-1">
            <span className="block font-medium">{say(a.name)}</span>
            <span className="text-muted-foreground">{[say(home.rooms.find((r) => r.id === a.roomId)?.name), say(a.detail)].filter(Boolean).join(" · ")}</span>
          </span>
          {action?.(a.id)}
        </li>
      ))}
    </ul>
  );
}
