"use client";

import { Building2 } from "lucide-react";
import Link from "next/link";
import { useApp } from "@/client/app";
import { isHere, navFor } from "@/components/nav";
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem, useSidebar,
} from "@/components/ui/sidebar";
import { HOME_OF } from "@/lib/paths";
import { usePath } from "@/lib/use-path";

export function AppSidebar() {
  const { t, actor, state } = useApp();
  const pathname = usePath();
  const { setOpenMobile } = useSidebar();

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
        {navFor(state, actor).map((group, i) => (
          <SidebarGroup key={i}>
            {group.label && <SidebarGroupLabel>{t(group.label)}</SidebarGroupLabel>}
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map(({ key, url, icon: Icon, count }) => {
                  const active = isHere(url, pathname);
                  const waiting = count?.(state, actor) ?? 0;
                  return (
                    <SidebarMenuItem key={url}>
                      <SidebarMenuButton asChild isActive={active}>
                        <Link href={url} aria-current={active ? "page" : undefined} onClick={() => setOpenMobile(false)}>
                          <Icon />
                          <span>{t(key)}</span>
                        </Link>
                      </SidebarMenuButton>
                      {waiting > 0 && <SidebarMenuBadge className="max-lg:top-3 bg-primary text-primary-foreground peer-hover/menu-button:text-primary-foreground peer-data-[active=true]/menu-button:text-primary-foreground">{waiting}</SidebarMenuBadge>}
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
