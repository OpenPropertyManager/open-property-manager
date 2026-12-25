"use client";

import { BookOpen, Building2, CircleHelp, CircleUser, FileText, HandCoins, Home, Info, KeyRound, LayoutDashboard, ListChecks, Mail, MapPin, Receipt, Settings, Ticket, Users, Wrench, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useApp } from "@/client/app";
import { waitingFor } from "@/client/next-step";
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem, useSidebar,
} from "@/components/ui/sidebar";
import type { Key } from "@/i18n/catalog";
import { HOME_OF, PATHS } from "@/lib/paths";
import { usePath } from "@/lib/use-path";
import type { Role } from "@/core/types";

type Item = { key: Key; url: string; icon: LucideIcon; count?: boolean };
const NAV: Record<Role, { label?: Key; items: Item[] }[]> = {
  tenant: [
    { items: [
      { key: "nav.dashboard", url: PATHS.tenant, icon: Home },
      { key: "nav.tickets", url: PATHS.tickets, icon: Ticket, count: true },
      { key: "nav.home", url: PATHS.myHome, icon: MapPin },
      { key: "nav.invoices", url: PATHS.invoices, icon: Receipt },
      { key: "nav.profile", url: PATHS.profile, icon: CircleUser },
    ] },
    { label: "nav.information", items: [
      { key: "nav.faq", url: PATHS.faq, icon: CircleHelp },
      { key: "nav.contact", url: PATHS.contact, icon: Mail },
      { key: "nav.about", url: PATHS.about, icon: FileText },
    ] },
  ],
  manager: [
    { label: "nav.manage", items: [
      { key: "nav.overview", url: PATHS.admin.overview, icon: LayoutDashboard },
      { key: "nav.adminTickets", url: PATHS.admin.tickets, icon: Ticket, count: true },
      { key: "nav.residents", url: PATHS.admin.residents, icon: Users },
      { key: "nav.homes", url: PATHS.admin.homes, icon: MapPin },
      { key: "nav.leases", url: PATHS.admin.leases, icon: KeyRound },
      { key: "nav.owners", url: PATHS.admin.owners, icon: HandCoins },
      { key: "nav.contractors", url: PATHS.admin.contractors, icon: Wrench },
      { key: "nav.adminInvoices", url: PATHS.admin.invoices, icon: Receipt },
      { key: "nav.tasks", url: PATHS.admin.tasks, icon: ListChecks },
      { key: "nav.requests", url: PATHS.admin.requests, icon: Mail },
      { key: "nav.knowledge", url: PATHS.admin.knowledge, icon: BookOpen },
      { key: "nav.settings", url: PATHS.admin.settings, icon: Settings },
    ] },
    { label: "nav.information", items: [{ key: "nav.about", url: PATHS.about, icon: Info }] },
  ],
  owner: [
    { items: [{ key: "nav.myHomes", url: PATHS.owner, icon: Home }] },
    { label: "nav.information", items: [{ key: "nav.about", url: PATHS.about, icon: Info }] },
  ],
  contractor: [
    { items: [{ key: "nav.jobs", url: PATHS.jobs, icon: Wrench, count: true }] },
    { label: "nav.information", items: [{ key: "nav.about", url: PATHS.about, icon: Info }] },
  ],
};

export function AppSidebar() {
  const { t, actor, state } = useApp();
  const pathname = usePath();
  const { setOpenMobile } = useSidebar();
  const waiting = waitingFor(state, actor);

  return (
    <Sidebar collapsible="offcanvas" variant="inset">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild className="data-[slot=sidebar-menu-button]:!p-1.5">
              <Link href={HOME_OF[actor.role]}>
                <Building2 className="!size-5" />
                <span className="text-base font-semibold">{t("app.name")}</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        {NAV[actor.role].map((group, i) => (
          <SidebarGroup key={i}>
            {group.label && <SidebarGroupLabel>{t(group.label)}</SidebarGroupLabel>}
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map(({ key, url, icon: Icon, count }) => {
                  const active = url === PATHS.tenant || url === PATHS.admin.overview ? pathname === url : pathname.startsWith(url) || (url === PATHS.tickets && pathname === PATHS.chat);
                  return (
                    <SidebarMenuItem key={url}>
                      <SidebarMenuButton asChild isActive={active}>
                        <Link href={url} aria-current={active ? "page" : undefined} onClick={() => setOpenMobile(false)}>
                          <Icon />
                          <span>{t(key)}</span>
                        </Link>
                      </SidebarMenuButton>
                      {count && waiting > 0 && <SidebarMenuBadge className="bg-primary text-primary-foreground peer-hover/menu-button:text-primary-foreground peer-data-[active=true]/menu-button:text-primary-foreground">{waiting}</SidebarMenuBadge>}
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
    </Sidebar>
  );
}
