"use client";

import { Menu } from "lucide-react";
import Link from "next/link";
import { useApp } from "@/client/app";
import { isHere, navFor, TABS } from "@/components/nav";
import { useSidebar } from "@/components/ui/sidebar";
import { usePath } from "@/lib/use-path";
import { cn } from "@/lib/utils";

const box = "relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-lg px-0.5 text-[0.6875rem] leading-none font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring";
const label = "w-full truncate text-center leading-tight";

/** The main pages, always in reach on a phone. */
export function TabBar() {
  const { t, actor, state } = useApp();
  const pathname = usePath();
  const { setOpenMobile } = useSidebar();
  const all = navFor(state, actor).flatMap((g) => g.items);
  const tabs = TABS[actor.role].flatMap((url) => all.find((i) => i.url === url) ?? []);
  const elsewhere = all.filter((i) => !tabs.includes(i));
  const more = elsewhere.some((i) => isHere(i.url, pathname)) && !tabs.some((i) => isHere(i.url, pathname));
  return (
    <nav aria-label={t("nav.main")} className="fixed inset-x-0 bottom-0 z-30 border-t bg-card pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden">
      <div className="mx-auto flex h-16 max-w-lg gap-1 px-1 py-1">
        {tabs.map(({ key, short, url, icon: Icon, count }) => {
          const here = isHere(url, pathname);
          const waiting = count?.(state, actor) ?? 0;
          return (
            <Link key={url} href={url} aria-current={here ? "page" : undefined} className={cn(box, here ? "text-primary" : "text-muted-foreground")}>
              <span className={cn("relative flex h-7 w-12 items-center justify-center rounded-full", here && "bg-primary/10")}><Icon aria-hidden className="size-5" />{waiting > 0 && <span className="absolute -top-0.5 right-0.5 min-w-4 rounded-full bg-primary px-1 text-center text-[0.625rem] leading-4 text-primary-foreground">{waiting}</span>}</span>
              <span className={label}>{t(short ?? key)}</span>
            </Link>
          );
        })}
        {elsewhere.length > 0 && (
          <button type="button" onClick={() => setOpenMobile(true)} className={cn(box, more ? "text-primary" : "text-muted-foreground")}>
            <span className={cn("flex h-7 w-12 items-center justify-center rounded-full", more && "bg-primary/10")}><Menu aria-hidden className="size-5" /></span>
            <span className={label}>{t("nav.more")}</span>
          </button>
        )}
      </div>
    </nav>
  );
}
