"use client";

import { FileText, House, Receipt, Search, Ticket, User, Wrench, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { useApp } from "@/client/app";
import { navFor } from "@/components/nav";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { addressOf } from "@/core/text";
import type { Key } from "@/i18n/catalog";
import { adminHomePath, adminInvoicePath, adminResidentPath, adminTicketPath, chatPath, documentPath, invoicePath, PATHS } from "@/lib/paths";
import { cn } from "@/lib/utils";

type Hit = { id: string; title: string; text?: string; href: string; icon: LucideIcon };
const flat = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Everything this person can see, in one place. It searches the records already in the app, so nothing leaves the browser. */
function useHits(q: string): { label: Key; hits: Hit[] }[] {
  const { t, say, state, actor, month } = useApp();
  const words = flat(q).split(/\s+/).filter(Boolean);
  const pick = (list: Hit[], n = 5) => list.filter((h) => { const text = flat(`${h.title} ${h.text ?? ""}`); return words.every((w) => text.includes(w)); }).slice(0, n);
  const pages: Hit[] = navFor(state, actor).flatMap((g) => g.items).flatMap((i) => (i.sub ?? [i]).map((s) => ({ id: s.url, title: t(s.key), text: i.sub && t(i.key), href: s.url, icon: s.icon })));
  if (!words.length) return [{ label: "find.pages", hits: pages.slice(0, 8) }];
  const manager = actor.role === "manager";
  const home = (id?: string) => { const h = state.homes.find((x) => x.id === id); return h ? addressOf(h) : ""; };
  const name = (id: string) => state.residents.find((r) => r.id === id)?.name ?? "";
  const groups: { label: Key; hits: Hit[] }[] = [{ label: "find.pages", hits: pick(pages) }];
  if (manager)
    groups.push(
      { label: "nav.residents", hits: pick(state.residents.map((r) => ({ id: r.id, title: r.name, text: [home(r.homeId), r.email].filter(Boolean).join(" · "), href: adminResidentPath(r.id), icon: User }))) },
      { label: "nav.homes", hits: pick(state.homes.map((h) => ({ id: h.id, title: addressOf(h), text: `${h.postalCode} ${h.city}`, href: adminHomePath(h.id), icon: House }))) },
      { label: "nav.contractors", hits: pick(state.contractors.filter((c) => !c.archived).map((c) => ({ id: c.id, title: c.name, text: c.trades.map((x) => t(`trade.${x}`)).join(", "), href: PATHS.admin.contractors, icon: Wrench }))) },
    );
  if (manager || actor.role === "tenant")
    groups.push(
      { label: manager ? "nav.adminTickets" : "nav.tickets", hits: pick(state.tickets.map((x) => ({ id: x.id, title: say(x.title), text: [x.id, home(x.homeId), manager && name(x.residentId)].filter(Boolean).join(" · "), href: manager ? adminTicketPath(x.id) : chatPath(x.id), icon: Ticket }))) },
      { label: manager ? "nav.adminInvoices" : "nav.invoices", hits: pick(state.invoices.map((i) => ({ id: i.id, title: i.id, text: [month(i.month), manager && name(i.residentId)].filter(Boolean).join(" · "), href: manager ? adminInvoicePath(i.id) : invoicePath(i.id), icon: Receipt }))) },
      { label: "nav.documents", hits: pick(state.documents.map((d) => ({ id: d.id, title: say(d.name), text: home(d.homeId), href: documentPath(actor.role, d.id), icon: FileText }))) },
    );
  return groups.filter((g) => g.hits.length);
}

function Results({ onClose }: { onClose: () => void }) {
  const { t } = useApp();
  const router = useRouter();
  const id = useId();
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const groups = useHits(q);
  const all = groups.flatMap((g) => g.hits);
  const now = Math.min(at, all.length - 1);
  const open = (href: string) => { onClose(); router.push(href); };
  useEffect(() => { document.getElementById(`${id}-${now}`)?.scrollIntoView({ block: "nearest" }); }, [id, now]);
  return (
    <>
      <div className="flex items-center gap-3 border-b px-4 pr-12">
        <Search aria-hidden className="size-5 shrink-0 text-muted-foreground" />
        <input
          autoFocus role="combobox" aria-expanded aria-controls={id} aria-autocomplete="list" aria-activedescendant={all.length ? `${id}-${now}` : undefined} aria-label={t("find.open")} placeholder={t("find.placeholder")} autoComplete="off" maxLength={80}
          className="h-14 w-full min-w-0 bg-transparent text-base outline-none placeholder:text-muted-foreground" value={q}
          onChange={(e) => { setQ(e.target.value); setAt(0); }}
          onKeyDown={(e) => {
            const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
            if (step && all.length) { e.preventDefault(); setAt((now + step + all.length) % all.length); }
            if (e.key === "Enter" && all[now]) { e.preventDefault(); open(all[now].href); }
          }}
        />
      </div>
      <div id={id} role="listbox" aria-label={t("find.open")} className="max-h-[min(26rem,60dvh)] overflow-y-auto p-2">
        {groups.map((g) => (
          <div key={g.label} role="group" aria-label={t(g.label)}>
            <p aria-hidden className="px-3 pt-3 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{t(g.label)}</p>
            {g.hits.map((h) => {
              const i = all.indexOf(h);
              return (
                <div key={h.id} id={`${id}-${i}`} role="option" aria-selected={i === now} onMouseMove={() => i !== now && setAt(i)} onClick={() => open(h.href)} className={cn("flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 py-1.5 text-sm", i === now && "bg-accent text-accent-foreground")}>
                  <h.icon aria-hidden className="size-4 shrink-0" /><span className="min-w-0"><span className="block truncate font-medium">{h.title}</span>{h.text && <span className="block truncate text-xs text-muted-foreground">{h.text}</span>}</span>
                </div>
              );
            })}
          </div>
        ))}
      </div>
      {!all.length && <p role="status" className="px-4 pb-8 text-center text-muted-foreground">{t("find.none", { q })}</p>}
      <p className="border-t px-4 py-2.5 text-xs text-muted-foreground max-lg:hidden">{t("find.keys")}</p>
    </>
  );
}

export function Finder() {
  const { t } = useApp();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); setOpen((o) => !o); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)} aria-keyshortcuts="Control+K Meta+K" className="w-full max-w-md justify-start gap-2.5 bg-background font-normal text-muted-foreground shadow-none max-lg:hidden">
        <Search aria-hidden />{t("find.open")}<kbd aria-hidden className="ml-auto rounded-md border bg-card px-1.5 py-0.5 font-sans text-[0.6875rem] font-medium">Ctrl K</kbd>
      </Button>
      <Button variant="ghost" size="icon" className="lg:hidden" aria-label={t("find.open")} onClick={() => setOpen(true)}><Search /></Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent aria-describedby={undefined} className="finder gap-0 overflow-hidden p-0 sm:max-w-xl">
          <DialogTitle className="sr-only">{t("find.open")}</DialogTitle>
          <Results onClose={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}
