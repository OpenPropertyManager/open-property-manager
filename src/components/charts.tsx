"use client";

import { useState } from "react";
import { useApp } from "@/client/app";
import { cn } from "@/lib/utils";

/** A top for the scale that divides into four round numbers. */
function niceTop(max: number) {
  const step = 10 ** Math.floor(Math.log10(max || 1));
  return [1, 2, 4, 6, 8, 10].map((n) => n * step).find((n) => n >= max)!;
}

/** Received and still open per month, stacked. The same numbers are in a table for screen readers. */
export function RentChart({ data }: { data: { month: string; received: number; open: number }[] }) {
  const { t, money, month, lang } = useApp();
  const [on, setOn] = useState<number>();
  const euros = (cents: number) => new Intl.NumberFormat(lang, { style: "currency", currency: "EUR", maximumFractionDigits: 1, notation: "compact" }).format(cents / 100);
  const short = (m: string) => new Intl.DateTimeFormat(lang, { month: "short", timeZone: "UTC" }).format(new Date(`${m}-01T00:00:00Z`));
  const top = niceTop(Math.max(...data.map((d) => d.received + d.open)));
  if (!data.some((d) => d.received + d.open)) return <p className="py-10 text-center text-muted-foreground">{t("chart.none")}</p>;
  return (
    <figure>
      <figcaption className="mb-4 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <span className="flex items-center gap-2"><span aria-hidden className="size-2.5 rounded-[3px] bg-primary" />{t("chart.received")}</span>
        <span className="flex items-center gap-2"><span aria-hidden className="size-2.5 rounded-[3px] bg-primary/35" />{t("chart.open")}</span>
      </figcaption>
      <div aria-hidden className="flex gap-3">
        <div className="flex h-52 flex-col justify-between text-right text-xs text-muted-foreground tabular-nums">{[1, 0.75, 0.5, 0.25, 0].map((n) => <span key={n} className="-my-2 leading-4">{euros(top * n)}</span>)}</div>
        <div className="min-w-0 flex-1">
          <div className="relative h-52">
            {[0, 1, 2, 3, 4].map((n) => <span key={n} className={cn("absolute inset-x-0 border-t", n < 4 && "border-dashed")} style={{ top: `${n * 25}%` }} />)}
            <div className="absolute inset-0 flex" onPointerLeave={() => setOn(undefined)}>
              {data.map((d, i) => (
                <div key={d.month} onPointerEnter={() => setOn(i)} onPointerDown={() => setOn(i)} className={cn("relative flex flex-1 flex-col items-center justify-end gap-0.5 rounded-t-lg transition-colors", on === i && "bg-muted/70")}>
                  {d.open > 0 && <span className="w-6 rounded-t bg-primary/35 max-sm:w-5" style={{ height: `${(d.open / top) * 100}%` }} />}
                  {d.received > 0 && <span className={cn("w-6 bg-primary max-sm:w-5", !d.open && "rounded-t")} style={{ height: `${(d.received / top) * 100}%` }} />}
                  {on === i && (
                    <div className={cn("pointer-events-none absolute top-1 z-10 w-max rounded-lg border bg-popover px-3 py-2 text-xs shadow-lg", i < data.length / 2 ? "left-1/2 ml-5" : "right-1/2 mr-5")}>
                      <p className="mb-1 font-semibold capitalize">{month(d.month)}</p>
                      <p className="flex justify-between gap-4"><span className="text-muted-foreground">{t("chart.received")}</span><span className="font-medium tabular-nums">{money(d.received)}</span></p>
                      <p className="flex justify-between gap-4"><span className="text-muted-foreground">{t("chart.open")}</span><span className="font-medium tabular-nums">{money(d.open)}</span></p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
          <div className="mt-2 flex text-xs text-muted-foreground">{data.map((d) => <span key={d.month} className="flex-1 text-center capitalize">{short(d.month)}</span>)}</div>
        </div>
      </div>
      <div className="sr-only"><table>
        <caption>{t("chart.rent")}</caption>
        <thead><tr><th scope="col">{t("chart.month")}</th><th scope="col">{t("chart.received")}</th><th scope="col">{t("chart.open")}</th></tr></thead>
        <tbody>{data.map((d) => <tr key={d.month}><th scope="row">{month(d.month)}</th><td>{money(d.received)}</td><td>{money(d.open)}</td></tr>)}</tbody>
      </table></div>
    </figure>
  );
}

/** Parts of a whole. Every part is named with its number beside the ring, so colour is never the only sign. */
export function Ring({ parts, label }: { parts: { name: string; n: number; color: string }[]; label: string }) {
  const total = parts.reduce((s, p) => s + p.n, 0);
  const shown = parts.filter((p) => p.n);
  const R = 42;
  const round = 2 * Math.PI * R;
  const gap = shown.length > 1 ? 3 : 0;
  let from = 0;
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-4">
      <div className="relative size-40 shrink-0">
        <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
          <circle cx="50" cy="50" r={R} fill="none" strokeWidth="11" className="stroke-muted" />
          {shown.map((p) => {
            const size = (p.n / total) * round;
            const arc = <circle key={p.name} cx="50" cy="50" r={R} fill="none" strokeWidth="11" stroke={p.color} strokeDasharray={`${size - gap} ${round}`} strokeDashoffset={-from} />;
            from += size;
            return arc;
          })}
        </svg>
        <p className="absolute inset-0 flex flex-col items-center justify-center"><span className="text-3xl font-bold tabular-nums">{total}</span><span className="text-xs text-muted-foreground">{label}</span></p>
      </div>
      <ul className="min-w-36 flex-1 space-y-3 text-sm">
        {parts.map((p) => <li key={p.name} className="flex items-center gap-2.5"><span aria-hidden className="size-2.5 rounded-[3px]" style={{ background: p.color }} /><span className="flex-1">{p.name}</span><span className="font-semibold tabular-nums">{p.n}</span></li>)}
      </ul>
    </div>
  );
}
