"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useApp } from "@/client/app";
import { AppSidebar } from "@/components/app-sidebar";
import { AppFooter, Crumbs } from "@/components/frame";
import { hasLeft, navFor } from "@/components/nav";
import { TabBar } from "@/components/tab-bar";
import { SiteHeader } from "@/components/site-header";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { setLook, useLook } from "@/lib/look";
import { HOME_OF, PATHS, roleOf } from "@/lib/paths";
import { usePath } from "@/lib/use-path";
import { cn } from "@/lib/utils";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const { ready, moving, actor, session, state, t } = useApp();
  const look = useLook();
  const pathname = usePath();
  const router = useRouter();
  const signedOut = session?.mode === "live" && !session.actor;
  /** A conversation gets the whole screen of a phone, like any messaging app. */
  const chat = pathname === PATHS.chat;
  const invited = ready && actor.role === "tenant" && state.residents[0]?.status === "invited";
  const role = roleOf(pathname);
  const left = hasLeft(state, actor);
  const wrong = (role !== null && role !== actor.role) || (left && role === "tenant" && !navFor(state, actor).some((g) => g.items.some((i) => pathname.startsWith(i.url))));

  useEffect(() => {
    if (!ready || moving) return;
    if (signedOut) router.replace("/");
    else if (invited) router.replace(PATHS.onboarding);
    else if (wrong) router.replace(left ? PATHS.invoices : HOME_OF[actor.role]);
  }, [ready, moving, signedOut, invited, wrong, left, actor.role, router]);

  if (!ready || signedOut || invited || wrong)
    return (
      <div className="flex min-h-dvh items-center justify-center gap-2 text-muted-foreground" role="status">
        <Loader2 className="h-5 w-5 animate-spin" />{t("common.loading")}
      </div>
    );

  return (
    <SidebarProvider open={look.menu === "expanded"} onOpenChange={(open) => setLook({ menu: open ? "expanded" : "collapsed" })} style={{ "--sidebar-width": "calc(var(--spacing) * 64)", "--header-height": "calc(var(--spacing) * 16)" } as React.CSSProperties}>
      <a href="#content" className="sr-only z-50 rounded bg-primary px-3 py-2 text-primary-foreground focus:not-sr-only focus:absolute focus:top-2 focus:left-2">{t("nav.skip")}</a>
      <AppSidebar />
      <SidebarInset className="min-w-0">
        <SiteHeader />
        <div className={cn("flex w-full flex-1 flex-col lg:px-6 lg:py-6 lg:[[data-width=boxed]_&]:mx-auto lg:[[data-width=boxed]_&]:max-w-6xl", chat ? "max-lg:p-0" : "max-lg:p-3 max-lg:pb-[calc(var(--bar)+0.75rem)]")}>
          <Crumbs />
          <div id="content" tabIndex={-1} className="@container/main flex min-w-0 flex-1 flex-col gap-2 outline-none">
            {left && <p className="mb-2 rounded-lg bg-accent p-3 text-sm text-accent-foreground print:hidden">{t("res.gone")}</p>}
            {children}
          </div>
        </div>
        {!chat && <AppFooter />}
        {!chat && <TabBar />}
      </SidebarInset>
    </SidebarProvider>
  );
}
