import { ArrowRight, BookOpen, Building2, Check, CircleHelp, CircleMinus, CodeXml, CreditCard, DoorOpen, FileInput, FileSpreadsheet, HandCoins, HeartHandshake, House, KeyRound, Landmark, ListChecks, Mail, Megaphone, MessageSquareText, Minus, Scale, ScrollText, TrendingUp, UserCog, Wrench, type LucideIcon } from "lucide-react";
import type { StaticImageData } from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Lang } from "@/core/types";
import { LANGS } from "@/i18n/catalog";
import { cn } from "@/lib/utils";
import { PATHS } from "@/lib/paths";
import { HELP_URL, REPO_URL } from "@/lib/project";
import { COPY, PRODUCTS, SOURCES } from "./content";
import { SHOTS, type Picture } from "./shots";

const PORTAL_ICONS: LucideIcon[] = [House, UserCog, Wrench, KeyRound];
const MORE_ICONS: LucideIcon[] = [ScrollText, TrendingUp, HandCoins, Megaphone, FileInput, DoorOpen, ListChecks, BookOpen, Mail, CreditCard, Scale, FileSpreadsheet];
const HELP_ICONS: LucideIcon[] = [Landmark, FileInput, MessageSquareText, CodeXml];
const wrap = "mx-auto w-full max-w-6xl px-5";
const focus = "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";
const home = (lang: Lang) => (lang === "en" ? "/" : `/${lang}`);
const file = (path: string) => `${REPO_URL}/blob/main/${path}`;

const Shot = ({ src, alt, className, eager }: { src: StaticImageData; alt: string; className?: string; eager?: boolean }) => (
  // eslint-disable-next-line @next/next/no-img-element -- already the right size, and there is no image server on static hosting
  <img src={src.src} width={src.width} height={src.height} alt={alt} loading={eager ? "eager" : "lazy"} decoding="async" className={cn("h-auto w-full", className)} />
);

/** A phone gets the picture of the phone layout, which it can show at a readable size. */
const Shown = ({ picture, alt, className }: { picture: Picture; alt: string; className?: string }) => (
  <picture>
    <source media="(max-width: 639px)" srcSet={picture.small.src} width={picture.small.width} height={picture.small.height} />
    <Shot src={picture.wide} alt={alt} className={className} />
  </picture>
);

function Section({ id, title, text, className, children }: { id?: string; title: string; text?: string; className?: string; children: ReactNode }) {
  return (
    <section id={id} className={cn("scroll-mt-20 py-16 md:py-24", className)}>
      <div className={wrap}>
        <h2 className="max-w-3xl text-3xl font-bold tracking-tight text-balance md:text-4xl">{title}</h2>
        {text && <p className="mt-3 max-w-2xl text-lg text-pretty text-muted-foreground">{text}</p>}
        <div className="mt-10">{children}</div>
      </div>
    </section>
  );
}

const Action = ({ href, main, light, children }: { href: string; main?: boolean; light?: boolean; children: ReactNode }) => {
  const style = cn("inline-flex min-h-12 items-center justify-center gap-2 rounded-lg px-5 font-semibold transition-colors", focus,
    main ? (light ? "bg-white text-[#0f1729] hover:bg-accent" : "bg-primary text-primary-foreground hover:bg-primary/90") : light ? "border border-white/50 text-white hover:bg-white/10" : "border border-border hover:bg-accent");
  return href.startsWith("http") ? <a href={href} className={style}>{children}</a> : <Link href={href} prefetch={false} className={style}>{children}</Link>;
};

export function Site({ lang }: { lang: Lang }) {
  const c = COPY[lang];
  const shots = SHOTS[lang];
  const demo = `${PATHS.start}?lang=${lang}`;
  const help = HELP_URL && `${HELP_URL}?lang=${lang}`;
  const nav = [["#features", c.nav.features], ["#compare", c.nav.compare], ...(help ? [["#work", c.work.nav] as const] : []), ["#install", c.nav.install], ["#contribute", c.nav.contribute]] as const;

  const cell = (v: string) => {
    if (v === "y") return <span className="inline-flex items-center gap-1.5"><Check aria-hidden className="size-4 text-success" />{c.compare.yes}</span>;
    if (v === "n") return <span className="inline-flex items-center gap-1.5"><CircleMinus aria-hidden className="size-4 text-muted-foreground" />{c.compare.no}</span>;
    if (v === "?") return <span className="text-muted-foreground">{c.compare.unknown}</span>;
    return c.compare.cells[v] ?? v;
  };

  return (
    <>
      <a href="#main" className="sr-only z-50 rounded-md bg-card px-4 py-2 focus:not-sr-only focus:fixed focus:top-3 focus:left-3">{c.skip}</a>
      <header className="sticky top-0 z-40 border-b border-white/15 bg-[#0f1729] text-white">
        <div className={cn(wrap, "flex h-16 items-center gap-4")}>
          <Link href={home(lang)} className={cn("mr-auto flex items-center gap-2 rounded font-semibold", focus)}><Building2 aria-hidden className="size-5" /><span className="max-sm:sr-only">Open Property Manager</span></Link>
          <nav aria-label={c.nav.menu} className="hidden gap-6 text-sm lg:flex">{nav.map(([href, text]) => <a key={href} href={href} className={cn("rounded py-2 text-white/85 hover:text-white", focus)}>{text}</a>)}</nav>
          <nav aria-label={c.nav.lang} className="flex">{LANGS.map((l) => <Link key={l.id} href={home(l.id)} hrefLang={l.id} lang={l.id} aria-label={`${l.id.toUpperCase()} ${l.label}`} aria-current={l.id === lang ? "page" : undefined} className={cn("flex min-h-10 min-w-9 items-center justify-center rounded text-sm uppercase", focus, l.id === lang ? "font-bold underline underline-offset-4" : "text-white/80 hover:text-white")}>{l.id}</Link>)}</nav>
          <Link href={demo} prefetch={false} className={cn("inline-flex min-h-10 items-center rounded-lg bg-white px-4 text-sm font-semibold text-[#0f1729] hover:bg-accent", focus)}>{c.nav.demo}</Link>
        </div>
      </header>

      <main id="main">
        <div className="overflow-hidden bg-[linear-gradient(#0f1729_78%,var(--card)_78%)] text-white">
          <div className={cn(wrap, "pt-14 pb-10 md:pt-24")}>
            <div className="max-w-3xl">
              <h1 className="text-4xl leading-[1.05] font-bold tracking-tight text-balance sm:text-5xl md:text-6xl">{c.hero.h}</h1>
              <p className="mt-5 max-w-2xl text-lg text-pretty text-white/90 md:text-xl">{c.hero.p}</p>
              <div className="mt-8 flex flex-wrap gap-3"><Action href={demo} main light>{c.hero.demo}<ArrowRight aria-hidden className="size-4" /></Action><Action href={REPO_URL} light><CodeXml aria-hidden className="size-4" />{c.hero.code}</Action></div>
              <p className="mt-4 text-sm text-white/80">{c.hero.note}</p>
            </div>
            <div className="relative mt-12 md:mt-16 md:pr-24">
              <Shot src={shots.overview} alt={c.alt.overview} eager className="rounded-xl border border-white/15 shadow-2xl max-md:hidden" />
              <Shot src={shots.phone} alt={c.alt.phone} eager className="rounded-3xl border-[6px] border-[#0b1320] shadow-2xl max-md:mx-auto max-md:max-w-72 md:absolute md:right-0 md:-bottom-4 md:w-56 lg:w-64" />
            </div>
          </div>
        </div>

        <ul className={cn(wrap, "flex flex-wrap justify-center gap-x-8 gap-y-2 py-8 text-sm font-medium text-muted-foreground")}>{c.facts.map((f) => <li key={f} className="flex items-center gap-2"><Check aria-hidden className="size-4 text-success" />{f}</li>)}</ul>

        <Section title={c.portals.h} text={c.portals.p}>
          <ul className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            {c.portals.items.map((x, i) => { const Icon = PORTAL_ICONS[i]; return <li key={x.t} className="border-t-2 border-primary pt-5"><Icon aria-hidden className="size-7 text-primary" /><h3 className="mt-3 text-xl font-semibold">{x.t}</h3><p className="mt-2 text-muted-foreground">{x.p}</p></li>; })}
          </ul>
        </Section>

        <Section title={c.steps.h} text={c.steps.p} className="bg-background">
          <ol className="grid gap-x-8 gap-y-10 md:grid-cols-2 lg:grid-cols-3">
            {c.steps.items.map((x, i) => <li key={x.t} className="flex gap-4"><span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground">{i + 1}</span><div><h3 className="pt-1.5 text-lg font-semibold">{x.t}</h3><p className="mt-1 text-muted-foreground">{x.p}</p></div></li>)}
          </ol>
        </Section>

        <Section id="features" title={c.show.h}>
          <div className="grid gap-6 lg:grid-cols-2">
            {([["assign", shots.assign], ["safety", shots.safety], ["bank", shots.bank], ["statement", shots.statement], ["sign", shots.sign], ["inspect", shots.inspect], ["photo", shots.photo], ["quote", shots.quote]] as const).map(([key, src]) => (
              <figure key={key} className="flex flex-col overflow-hidden rounded-xl border bg-background">
                <figcaption className="p-6 max-sm:p-4"><h3 className="text-xl font-semibold">{c.show[key].t}</h3><p className="mt-2 text-muted-foreground">{c.show[key].p}</p></figcaption>
                <div className="flex-1 pl-6 max-sm:pl-4"><Shown picture={src} alt={c.alt[key]} className="rounded-tl-lg border-t border-l shadow-lg" /></div>
              </figure>
            ))}
          </div>
          <h3 className="mt-16 text-2xl font-bold tracking-tight">{c.more.h}</h3>
          <ul className="mt-6 grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {c.more.items.map((x, i) => { const Icon = MORE_ICONS[i]; return <li key={x.t} className="flex gap-4"><Icon aria-hidden className="mt-0.5 size-6 shrink-0 text-primary" /><div><h4 className="font-semibold">{x.t}</h4><p className="mt-1 text-muted-foreground">{x.p}</p></div></li>; })}
          </ul>
        </Section>

        <Section id="compare" title={c.compare.h} text={c.compare.p} className="bg-background">
          <div className="overflow-x-auto rounded-xl border bg-card" tabIndex={0} role="region" aria-label={c.compare.h}>
            <table className="w-full min-w-[56rem] max-sm:min-w-[48rem] text-left text-sm">
              <thead><tr className="border-b">{[c.compare.feature, ...PRODUCTS.map((p) => p.name)].map((name, i) => <th key={name} scope="col" className={cn("p-3.5 align-bottom font-semibold", i === 0 && "sticky left-0 z-10 w-52 bg-card max-sm:w-32 max-sm:border-r", i === 1 && "bg-accent text-accent-foreground")}>{name}</th>)}</tr></thead>
              <tbody>{c.compare.rows.map((row, r) => <tr key={row} className="border-b last:border-0"><th scope="row" className="sticky left-0 z-10 bg-card p-3.5 font-medium max-sm:border-r">{row}</th>{PRODUCTS.map((p, i) => <td key={p.name} className={cn("p-3.5", i === 0 && "bg-accent text-accent-foreground")}>{cell(p.cells[r])}</td>)}</tr>)}</tbody>
            </table>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">{c.compare.note}</p>
          <p className="mt-1 text-sm text-muted-foreground">{c.compare.sources}: {SOURCES.map(([name, url], i) => <span key={url}>{i > 0 && ", "}<a href={url} className="font-medium text-primary underline underline-offset-4">{name}</a></span>)}</p>
        </Section>

        <Section title={c.free.h} text={c.free.p}>
          <ul className="grid gap-8 md:grid-cols-3">{c.free.items.map((x) => <li key={x.t} className="border-t-2 border-primary pt-5"><h3 className="text-lg font-semibold">{x.t}</h3><p className="mt-2 text-muted-foreground">{x.p}</p></li>)}</ul>
        </Section>

        {help && (
          <Section id="work" title={c.work.h} text={c.work.p} className="bg-accent">
            <ol className="grid gap-8 md:grid-cols-3">{c.work.items.map((x, i) => <li key={x.t}><span aria-hidden className="flex size-9 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground">{i + 1}</span><h3 className="mt-4 text-lg font-semibold">{x.t}</h3><p className="mt-2">{x.p}</p></li>)}</ol>
            <div className="mt-10"><Action href={help} main>{c.work.go}<ArrowRight aria-hidden className="size-4" /></Action></div>
          </Section>
        )}

        <Section id="install" title={c.install.h} text={c.install.p} className="bg-background">
          <div className="grid gap-6 lg:grid-cols-[5fr_4fr]">
            {([[c.install.try, `git clone \\\n  ${REPO_URL}\ncd ${REPO_URL.split("/").at(-1)}\nnpm install\nnpm run dev`, ""], [c.install.own, `docker compose up -d --build\ndocker compose exec app node setup.cjs \\\n  --org "Canal Homes" --email you@example.com`, c.install.secrets]] as const).map(([title, code, note]) => (
              <div key={title} className="min-w-0"><h3 className="text-lg font-semibold">{title}</h3><pre className="mt-3 rounded-xl whitespace-pre-wrap [overflow-wrap:anywhere] bg-[#0b1320] p-5 font-mono text-sm leading-relaxed text-[#e2f3f8]"><code>{code}</code></pre>{note && <p className="mt-2 text-sm text-muted-foreground">{note}</p>}</div>
            ))}
          </div>
          <div className="mt-8"><Action href={file("docs/install.md")}><BookOpen aria-hidden className="size-4" />{c.install.docs}</Action></div>
        </Section>

        <Section title={c.status.h} text={c.status.p}>
          <div className="grid gap-10 md:grid-cols-2">
            <div><h3 className="text-lg font-semibold">{c.status.works}</h3><ul className="mt-3 space-y-2.5">{c.status.worksItems.map((x) => <li key={x} className="flex gap-3"><Check aria-hidden className="mt-0.5 size-5 shrink-0 text-success" />{x}</li>)}</ul></div>
            <div><h3 className="text-lg font-semibold">{c.status.notYet}</h3><ul className="mt-3 space-y-2.5">{c.status.notYetItems.map((x) => <li key={x} className="flex gap-3"><Minus aria-hidden className="mt-0.5 size-5 shrink-0 text-muted-foreground" />{x}</li>)}</ul><a href={file("ROADMAP.md")} className="mt-4 inline-flex min-h-10 items-center font-medium text-primary underline underline-offset-4">{c.status.roadmap}</a></div>
          </div>
        </Section>

        <Section id="contribute" title={c.help.h} text={c.help.p} className="bg-background">
          <ul className="grid gap-x-10 gap-y-8 sm:grid-cols-2">{c.help.items.map((x, i) => { const Icon = HELP_ICONS[i]; return <li key={x.t} className="flex gap-4"><Icon aria-hidden className="mt-0.5 size-6 shrink-0 text-primary" /><div><h3 className="text-lg font-semibold">{x.t}</h3><p className="mt-1 text-muted-foreground">{x.p}</p></div></li>; })}</ul>
          <div className="mt-10 flex flex-wrap gap-3"><Action href={file("CONTRIBUTING.md")} main><HeartHandshake aria-hidden className="size-4" />{c.help.start}</Action><Action href={`${REPO_URL}/issues`}><CircleHelp aria-hidden className="size-4" />{c.help.issues}</Action></div>
        </Section>

        <div className="bg-[#0f1729] text-white">
          <div className={cn(wrap, "flex flex-col gap-8 py-16 md:flex-row md:items-center md:justify-between md:py-20")}>
            <div className="max-w-xl"><h2 className="text-3xl font-bold tracking-tight md:text-4xl">{c.end.h}</h2><p className="mt-3 text-lg text-white/90">{c.end.p}</p></div>
            <div className="flex flex-wrap gap-3"><Action href={demo} main light>{c.hero.demo}<ArrowRight aria-hidden className="size-4" /></Action>{help && <Action href={help} light>{c.work.go}</Action>}</div>
          </div>
        </div>
      </main>

      <footer className="bg-[#0b1320] text-sm text-slate-300">
        <div className={cn(wrap, "flex flex-col gap-8 py-12 md:flex-row md:justify-between")}>
          <div className="max-w-sm"><p className="flex items-center gap-2 font-semibold text-white"><Building2 aria-hidden className="size-5" />Open Property Manager</p><p className="mt-2">{c.foot.line}</p><p className="mt-2">{c.foot.fiction}</p></div>
          <nav aria-label={c.foot.project}><ul className="grid gap-x-10 sm:grid-cols-2">{([["GitHub", REPO_URL], [c.foot.docs, file("docs/install.md")], [c.foot.licence, file("LICENSE")], [c.status.roadmap, file("ROADMAP.md")], [c.help.start, file("CONTRIBUTING.md")], [c.foot.security, file("SECURITY.md")]] as const).map(([text, href]) => <li key={href}><a href={href} className={cn("inline-flex min-h-10 items-center rounded hover:text-white hover:underline", focus)}>{text}</a></li>)}</ul></nav>
        </div>
      </footer>
    </>
  );
}
