"use client";

import { Search, type LucideIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useApp } from "@/client/app";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { phaseOf } from "@/core/text";
import type { Ticket, Urgency } from "@/core/types";
import { cn } from "@/lib/utils";

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-x-6 gap-y-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {/* On a phone the actions are one row you can push aside, with the main one first. */}
      {children && <div className="no-scrollbar flex flex-wrap items-center gap-2 max-sm:-mx-3 max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:px-3 max-sm:py-1 max-sm:[&>.bg-primary]:-order-1">{children}</div>}
    </div>
  );
}

export type Tint = "blue" | "green" | "yellow" | "red" | "purple";
export function StatCard({ title, value, sub, icon: Icon, tone = "blue" }: { title: string; value: ReactNode; sub: string; icon: LucideIcon; tone?: Tint }) {
  return (
    <Card className={cn("relative gap-1 overflow-hidden py-5 before:absolute before:inset-x-0 before:top-0 before:h-1 before:bg-(--tone) max-md:gap-0 max-md:py-3.5", `tint-${tone}`)}>
      <CardHeader className="flex flex-row items-center justify-between gap-2 max-md:px-3">
        <CardTitle className="text-sm font-medium text-muted-foreground max-md:text-xs">{title}</CardTitle>
        <span className="tile max-md:size-7"><Icon aria-hidden className="size-4.5 text-current! max-md:size-4" /></span>
      </CardHeader>
      <CardContent className="max-md:px-3">
        <div className="text-2xl font-bold tracking-tight tabular-nums max-md:text-xl max-[22rem]:text-lg">{value}</div>
        <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>
      </CardContent>
    </Card>
  );
}

export function SearchInput({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <div className="relative min-w-0 flex-1 basis-40 sm:max-w-sm">
      <Search aria-hidden className="absolute top-1/2 left-2.5 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
      <Input type="search" aria-label={label} placeholder={label} value={value} onChange={(e) => onChange(e.target.value)} className="pl-8" />
    </div>
  );
}

export function Field({ id, label, help, children }: { id: string; label: string; help?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {help && <p className="text-xs text-muted-foreground">{help}</p>}
    </div>
  );
}

/** The browser's own list: works on every phone and stays usable with hundreds of options. */
export function Choice({ id, options, value, initial, onChange, label }: { id: string; options: readonly (readonly [string, string])[]; value?: string; initial?: string; onChange?: (v: string) => void; label?: string }) {
  return (
    <select id={id} name={id} aria-label={label} className="h-9 w-full min-w-0 rounded-lg border border-input bg-background px-2 max-lg:h-11 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring lg:text-sm" {...(onChange ? { value, onChange: (e) => onChange(e.target.value) } : { defaultValue: initial })}>
      {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
    </select>
  );
}

/** A checkbox with its text, large enough for a thumb. */
export function Check({ checked, onChange, disabled, children }: { checked: boolean; onChange: (on: boolean) => void; disabled?: boolean; children: ReactNode }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm lg:min-h-9">
      <input type="checkbox" className="size-5 shrink-0 accent-primary sm:size-4" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} /><span>{children}</span>
    </label>
  );
}

/** Long lists start short, so a page with hundreds of rows stays quick. */
export function useMore<T>(list: T[], size = 40) {
  const { t } = useApp();
  const [n, setN] = useState(size);
  return { shown: list.slice(0, n), more: list.length > n ? <div className="pt-4 text-center"><Button variant="outline" onClick={() => setN(n + size)}>{t("common.more", { n: list.length - n })}</Button></div> : null };
}

export const Empty = ({ children }: { children: ReactNode }) => <div className="py-10 text-center text-muted-foreground">{children}</div>;

const TONES = {
  blue: "border-blue-300 bg-blue-100 text-blue-900 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-200",
  yellow: "border-yellow-300 bg-yellow-100 text-yellow-900 dark:border-yellow-800 dark:bg-yellow-950 dark:text-yellow-200",
  green: "border-green-300 bg-green-100 text-green-900 dark:border-green-800 dark:bg-green-950 dark:text-green-200",
  red: "border-red-300 bg-red-100 text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-200",
  gray: "border-gray-300 bg-gray-100 text-gray-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200",
} as const;
export type Tone = keyof typeof TONES;
export const Tag = ({ tone, children }: { tone: Tone; children: ReactNode }) => <Badge variant="outline" className={cn("max-w-full shrink text-left whitespace-normal", TONES[tone])}>{children}</Badge>;

export function StatusBadge({ ticket }: { ticket: Ticket }) {
  const { t } = useApp();
  const tone = ({ open: "blue", in_progress: "yellow", closed: "green" } as const)[phaseOf(ticket)];
  return <Tag tone={tone}>{t(`status.${ticket.status}`)}</Tag>;
}

export function UrgencyBadge({ urgency }: { urgency: Urgency }) {
  const { t } = useApp();
  if (urgency === "emergency") return <Badge variant="destructive">{t("urgency.emergency")}</Badge>;
  return <Tag tone={urgency === "urgent" ? "red" : "gray"}>{t(`urgency.${urgency}`)}</Tag>;
}

export function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="mb-1 text-sm text-muted-foreground">{label}</p>
      <div className="font-medium">{children}</div>
    </div>
  );
}
