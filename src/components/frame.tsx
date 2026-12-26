"use client";

import { ChevronRight, House } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useApp } from "@/client/app";
import { isHere, navFor } from "@/components/nav";
import { addressOf } from "@/core/text";
import { HOME_OF, REPO } from "@/lib/paths";
import { usePath } from "@/lib/use-path";

function Trail() {
  const { t, state, actor } = useApp();
  const path = usePath();
  const query = useSearchParams();
  const home = HOME_OF[actor.role];
  if (path === home) return null;
  const item = navFor(state, actor).flatMap((g) => g.items).find((i) => isHere(i.url, path));
  if (!item) return null;
  const sub = item.sub?.find((s) => s.url === path);
  const id = path === item.url ? null : (query.get("id") ?? query.get("ticket"));
  const place = state.homes.find((h) => h.id === id);
  const last = sub ? t(sub.key) : (state.residents.find((r) => r.id === id)?.name ?? (place ? addressOf(place) : id));
  const arrow = <ChevronRight aria-hidden className="size-3.5 shrink-0" />;
  return (
    <nav aria-label={t("nav.crumbs")} className="mb-3 text-sm text-muted-foreground max-lg:hidden print:hidden">
      <ol className="flex items-center gap-1.5">
        <li><Link href={home} aria-label={t("nav.toStart")} className="flex rounded hover:text-primary"><House aria-hidden className="size-4" /></Link></li>
        <li className="flex items-center gap-1.5">{arrow}{last ? <Link href={item.url} className="rounded hover:text-primary">{t(item.key)}</Link> : <span aria-current="page" className="font-medium text-foreground">{t(item.key)}</span>}</li>
        {last && <li className="flex items-center gap-1.5">{arrow}<span aria-current="page" className="font-medium text-foreground">{last}</span></li>}
      </ol>
    </nav>
  );
}

/** Where you are, on larger screens. A phone has the back button on the page. */
export const Crumbs = () => <Suspense fallback={null}><Trail /></Suspense>;

export function AppFooter() {
  const { t } = useApp();
  const link = "rounded font-medium text-foreground underline-offset-4 hover:text-primary hover:underline";
  return (
    <footer className="mt-auto flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t px-6 py-4 text-sm text-muted-foreground max-lg:hidden print:hidden">
      <p>{t("app.name")} · {t("foot.licence")}</p>
      <p className="flex gap-5"><a className={link} href={`${REPO}#readme`} target="_blank" rel="noreferrer">{t("foot.docs")}</a><a className={link} href={REPO} target="_blank" rel="noreferrer">{t("foot.code")}</a></p>
    </footer>
  );
}
