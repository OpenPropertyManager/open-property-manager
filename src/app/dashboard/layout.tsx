"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useApp } from "@/client/app";
import { AppSidebar } from "@/components/app-sidebar";
import { SiteHeader } from "@/components/site-header";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { HOME_OF, PATHS, roleOf } from "@/lib/paths";
import { usePath } from "@/lib/use-path";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const { ready, moving, actor, session, state, t } = useApp();
  const pathname = usePath();
  const router = useRouter();
  const signedOut = session?.mode === "live" && !session.actor;
  const invited = ready && actor.role === "tenant" && state.residents[0]?.status === "invited";
  const role = roleOf(pathname);
  const wrong = role !== null && role !== actor.role;

  useEffect(() => {
    if (!ready || moving) return;
    if (signedOut) router.replace("/");
    else if (invited) router.replace(PATHS.onboarding);
    else if (wrong) router.replace(HOME_OF[actor.role]);
  }, [ready, moving, signedOut, invited, wrong, actor.role, router]);

  if (!ready || signedOut || invited || wrong)
    return (
      <div className="flex min-h-dvh items-center justify-center gap-2 text-muted-foreground" role="status">
        <Loader2 className="h-5 w-5 animate-spin" />{t("common.loading")}
      </div>
    );

  return (
    <SidebarProvider style={{ "--sidebar-width": "calc(var(--spacing) * 64)", "--header-height": "calc(var(--spacing) * 14)" } as React.CSSProperties}>
      <a href="#content" className="sr-only z-50 rounded bg-primary px-3 py-2 text-primary-foreground focus:not-sr-only focus:absolute focus:top-2 focus:left-2">{t("nav.skip")}</a>
      <AppSidebar />
      <SidebarInset className="min-w-0">
        <SiteHeader />
        <div className="flex flex-1 flex-col bg-background p-3 pb-6 md:px-8 md:py-5">
          <div id="content" tabIndex={-1} className="@container/main flex min-h-[calc(100dvh-10rem)] min-w-0 flex-1 flex-col gap-2 rounded-xl border border-border bg-card p-3 shadow-sm outline-none md:p-6">
            {children}
          </div>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
