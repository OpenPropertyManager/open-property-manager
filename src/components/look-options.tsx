"use client";

import { Check, Monitor, Moon, RotateCcw, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useId, type ReactNode } from "react";
import { toast } from "sonner";
import { useApp } from "@/client/app";
import { Button } from "@/components/ui/button";
import type { Key } from "@/i18n/catalog";
import { DEFAULT_LOOK, LOOK, PRESETS, setLook, useLook, type LookKey } from "@/lib/look";
import { cn } from "@/lib/utils";

/** Real radio buttons under the tiles, so arrow keys and screen readers work as people expect. */
function Tiles<V extends string>({ label, values, value, onChange, name, face, className, quiet }: { /** The heading above already says it. */ quiet?: boolean; label: string; values: readonly V[]; value: V | undefined; onChange: (v: V) => void; name: (v: V) => string; face?: (v: V) => ReactNode; className?: string }) {
  const id = useId();
  return (
    <fieldset className="min-w-0">
      <legend className={cn("mb-2 text-sm font-semibold", quiet && "sr-only")}>{label}</legend>
      <div className={cn("grid gap-2", className ?? "grid-cols-[repeat(auto-fit,minmax(6.5rem,1fr))]")}>
        {values.map((v) => (
          <label key={v} className="relative flex min-h-11 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border bg-card px-2 py-2 text-center text-xs font-medium transition-colors hover:border-primary has-checked:border-primary has-checked:bg-accent has-checked:text-accent-foreground has-checked:ring-1 has-checked:ring-primary has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
            <input type="radio" name={id} value={v} checked={value === v} onChange={() => onChange(v)} className="absolute inset-0 cursor-pointer opacity-0" />
            {face?.(v)}<span>{name(v)}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const THEMES = ["light", "dark", "system"] as const;
const THEME_ICON = { light: Sun, dark: Moon, system: Monitor };
const PRESET = Object.keys(PRESETS) as (keyof typeof PRESETS)[];

/** A small drawing of the page for one choice. */
function Sketch({ side, header, boxed, narrow }: { side?: string; header?: "fixed" | "static"; boxed?: boolean; narrow?: boolean }) {
  return (
    <span aria-hidden className="flex h-10 w-16 overflow-hidden rounded border bg-background">
      <span className={cn("shrink-0", narrow ? "w-2" : "w-4", side ?? "bg-[#0f1729]")} />
      <span className="flex flex-1 flex-col"><span className={cn("h-2 border-b", header === "fixed" ? "bg-(--strong)" : "bg-card")} /><span className={cn("m-1 flex-1 rounded-sm bg-border", boxed && "mx-2.5")} /></span>
    </span>
  );
}

export function LookOptions({ wide }: { wide?: boolean }) {
  const { t } = useApp();
  const { theme, setTheme } = useTheme();
  const look = useLook();
  const one = <K extends LookKey>(key: K, prefix: string, face?: (v: string) => ReactNode, className?: string) => (
    <Tiles label={t(`look.${key}` as Key)} values={LOOK[key] as readonly string[]} value={look[key]} onChange={(v) => setLook({ [key]: v })} name={(v) => t(`${prefix}.${v}` as Key)} face={face} className={className} />
  );
  const dot = (accent: string) => <span aria-hidden data-accent={accent} className="flex size-6 items-center justify-center rounded-full bg-(--strong) text-white">{look.accent === accent && <Check className="size-3.5" />}</span>;
  const preset = PRESET.find((p) => (Object.keys(LOOK) as LookKey[]).every((k) => look[k] === { ...DEFAULT_LOOK, ...PRESETS[p] }[k]));
  const group = (title: Key, children: ReactNode, note?: Key) => (
    <section className={cn("space-y-5", wide ? "rounded-xl border bg-card p-5 max-md:p-4" : "border-t pt-5 first:border-0 first:pt-0")}>
      <h2 className="font-semibold tracking-tight">{t(title)}{note && <span className="ml-2 text-xs font-normal text-muted-foreground">{t(note)}</span>}</h2>
      {children}
    </section>
  );
  return (
    <div className={cn("gap-5", wide ? "grid items-start @4xl/main:grid-cols-2" : "flex flex-col")}>
      {group("look.colour", <>
        <Tiles label={t("theme.title")} values={THEMES} value={(theme as (typeof THEMES)[number]) ?? "light"} onChange={setTheme} name={(v) => t(`theme.${v}`)} face={(v) => { const Icon = THEME_ICON[v]; return <Icon aria-hidden className="size-5" />; }} className="grid-cols-3" />
        {one("accent", "accent", dot, "grid-cols-4")}
        {one("side", "side", (v) => <Sketch side={{ dark: "bg-[#0f1729]", light: "bg-white border-r", accent: "bg-(--strong)" }[v]} />, "grid-cols-3")}
      </>)}
      {group("look.presets", <Tiles quiet label={t("look.presets")} values={PRESET} value={preset} onChange={(p) => setLook({ ...DEFAULT_LOOK, ...PRESETS[p] })} name={(p) => t(`look.${p}`)} face={(p) => { const x = { ...DEFAULT_LOOK, ...PRESETS[p] }; return <span data-accent={x.accent}><Sketch side={{ dark: "bg-[#0f1729]", light: "bg-white border-r", accent: "bg-(--strong)" }[x.side]} header="fixed" /></span>; }} className="grid-cols-3" />)}
      {group("look.text", <>{one("font", "font", undefined, "grid-cols-3")}{one("size", "size", (v) => <span aria-hidden className={{ small: "text-sm", default: "text-lg", large: "text-2xl" }[v]}>Aa</span>, "grid-cols-3")}{one("radius", "radius", (v) => <span aria-hidden className={cn("size-6 border-t-2 border-l-2 border-current", { rounded: "rounded-tl-xl", medium: "rounded-tl-md", sharp: "" }[v])} />, "grid-cols-3")}</>)}
      {group("look.layout", <>{one("menu", "menu", (v) => <Sketch narrow={v === "collapsed"} />, "grid-cols-2")}{one("width", "width", (v) => <Sketch boxed={v === "boxed"} />, "grid-cols-2")}{one("header", "header", (v) => <Sketch header={v as "fixed"} />, "grid-cols-2")}{one("density", "density", undefined, "grid-cols-2")}</>, "look.wide")}
    </div>
  );
}

export function LookReset() {
  const { t } = useApp();
  const { setTheme } = useTheme();
  return <Button variant="outline" onClick={() => { setLook(DEFAULT_LOOK); setTheme("light"); toast.success(t("look.was")); }}><RotateCcw />{t("look.reset")}</Button>;
}
