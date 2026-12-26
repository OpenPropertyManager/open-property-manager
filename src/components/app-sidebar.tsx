"use client";

import { Building2, ChevronDown } from "lucide-react";
import Link from "next/link";
import { useApp } from "@/client/app";
import { isHere, navFor } from "@/components/nav";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem, SidebarMenuSub, SidebarMenuSubButton, SidebarMenuSubItem, useSidebar,
} from "@/components/ui/sidebar";
import { HOME_OF } from "@/lib/paths";
import { usePath } from "@/lib/use-path";
import { cn } from "@/lib/utils";

export function AppSidebar() {
  const { t, actor, state } = useApp();
  const pathname = usePath();
  const { setOpenMobile, state: size, isMobile } = useSidebar();
  const small = size === "collapsed" && !isMobile;
  const close = () => setOpenMobile(false);

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="h-(--header-height) justify-center border-b border-sidebar-border px-3 py-0">
        <Link href={HOME_OF[actor.role]} onClick={close} className="flex min-h-11 items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground"><Building2 aria-hidden className="size-5" /></span>
          <span className={cn("truncate text-[0.9375rem] font-bold tracking-tight", small && "sr-only")}>{actor.role === "manager" ? t("app.name") : state.settings.orgName}</span>
        </Link>
      </SidebarHeader>
      <SidebarContent className="gap-0 py-2">
        {navFor(state, actor).map((group, i) => (
          <SidebarGroup key={i} className="px-3 py-1">
            {group.label && <SidebarGroupLabel className="h-7 px-2.5 text-[0.6875rem] font-semibold tracking-wider text-sidebar-muted uppercase">{t(group.label)}</SidebarGroupLabel>}
            <SidebarGroupContent>
              <SidebarMenu className="gap-0.5">
                {group.items.map(({ key, url, icon: Icon, count, sub }) => {
                  const active = isHere(url, pathname);
                  const waiting = count?.(state, actor) ?? 0;
                  if (sub && small)
                    return (
                      <SidebarMenuItem key={url}>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild><SidebarMenuButton isActive={active}><Icon /><span>{t(key)}</span></SidebarMenuButton></DropdownMenuTrigger>
                          <DropdownMenuContent side="right" align="end" className="min-w-48">
                            {sub.map((s) => <DropdownMenuItem key={s.url} asChild><Link href={s.url} aria-current={pathname === s.url ? "page" : undefined}><s.icon />{t(s.key)}</Link></DropdownMenuItem>)}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </SidebarMenuItem>
                    );
                  return (
                    <SidebarMenuItem key={url}>
                      <SidebarMenuButton asChild isActive={active} tooltip={t(key)}>
                        <Link href={url} aria-current={active && !sub ? "page" : undefined} onClick={close}>
                          <Icon />
                          <span>{t(key)}</span>
                          {sub && <ChevronDown aria-hidden className={cn("ml-auto transition-transform", !active && "-rotate-90")} />}
                        </Link>
                      </SidebarMenuButton>
                      {waiting > 0 && <SidebarMenuBadge className={cn("right-2 rounded-full bg-sidebar-primary px-1.5 font-semibold text-sidebar-primary-foreground peer-hover/menu-button:text-sidebar-primary-foreground peer-data-[size=default]/menu-button:top-2 max-lg:peer-data-[size=default]/menu-button:top-3", active && "bg-sidebar-primary-foreground text-sidebar-primary peer-hover/menu-button:text-sidebar-primary peer-data-[active=true]/menu-button:text-sidebar-primary")}>{waiting}</SidebarMenuBadge>}
                      {sub && active && (
                        <SidebarMenuSub className="mt-1">
                          {sub.map((s) => (
                            <SidebarMenuSubItem key={s.url}>
                              <SidebarMenuSubButton asChild isActive={pathname === s.url}><Link href={s.url} aria-current={pathname === s.url ? "page" : undefined} onClick={close}><span>{t(s.key)}</span></Link></SidebarMenuSubButton>
                            </SidebarMenuSubItem>
                          ))}
                        </SidebarMenuSub>
                      )}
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
