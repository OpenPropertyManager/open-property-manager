"use client";

import { ArrowLeft, ArrowRight, Bell as BellIcon, Building2, Check, ChevronsUpDown, CircleCheck, Languages, LogOut, MoonStar, Palette, RotateCcw, Sun } from "lucide-react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/client/app";
import { attention } from "@/client/attention";
import { call } from "@/client/backends";
import { nextStep, waitingFor } from "@/client/next-step";
import { Tag } from "@/components/bits";
import { CreateMenu } from "@/components/create";
import { Finder } from "@/components/finder";
import { LookOptions, LookReset } from "@/components/look-options";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { SidebarTrigger } from "@/components/ui/sidebar";
import type { Actor, State } from "@/core/types";
import { LANGS } from "@/i18n/catalog";
import { HOME_OF, PATHS } from "@/lib/paths";
import { usePath } from "@/lib/use-path";
import { cn } from "@/lib/utils";

const initials = (name: string) => name.split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();

function personOf(state: State, actor: Actor) {
  if (actor.role === "tenant") return state.residents.find((r) => r.id === actor.id)?.name ?? "";
  if (actor.role === "contractor") return state.contractors.find((c) => c.id === actor.id)?.name ?? "";
  if (actor.role === "owner") return state.owners.find((o) => o.id === actor.id)?.name ?? "";
  return state.settings.orgName;
}

function RoleSwitcher() {
  const { t, all, actor, switchTo } = useApp();
  if (!all) return null;
  const go = (next: Actor) => {
    switchTo(next, HOME_OF[next.role]);
  };
  const groups: { role: Actor["role"]; people: { id: string; name: string }[] }[] = [
    { role: "tenant", people: all.residents.filter((r) => r.status === "active") },
    { role: "manager", people: [{ id: "m1", name: all.settings.orgName }] },
    { role: "owner", people: all.owners.filter((o) => !o.archived) },
    { role: "contractor", people: all.contractors.filter((c) => !c.archived) },
  ];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" data-testid="role-switcher">
          <span className="sr-only text-muted-foreground sm:not-sr-only">{t("demo.viewAs")}</span>{" "}
          {t(`role.${actor.role}`)}
          <ChevronsUpDown />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-[70vh] min-w-64 overflow-y-auto">
        {groups.map((g, i) => (
          <div key={g.role}>
            {i > 0 && <DropdownMenuSeparator />}
            <DropdownMenuLabel className="text-xs text-muted-foreground">{t(`role.${g.role}`)}</DropdownMenuLabel>
            {g.people.map((p) => {
              const waiting = waitingFor(all, { role: g.role, id: p.id });
              const current = actor.role === g.role && actor.id === p.id;
              return (
                <DropdownMenuItem key={p.id} onClick={() => go({ role: g.role, id: p.id })}>
                  <Check className={cn(!current && "opacity-0")} />
                  <span className="flex-1">{p.name}</span>
                  {waiting > 0 && <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground" aria-label={`${waiting} ${t("demo.waiting")}`}>{waiting}</span>}
                </DropdownMenuItem>
              );
            })}
          </div>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function UserMenu({ onReset, onLook }: { onReset: () => void; onLook: () => void }) {
  const { t, state, actor, lang, setLang, session } = useApp();
  const { resolvedTheme, setTheme } = useTheme();
  const name = personOf(state, actor) || t(`role.${actor.role}`);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="h-10 gap-2 px-1.5 max-lg:min-w-11" data-testid="user-menu">
          <Avatar className="h-8 w-8" aria-hidden><AvatarFallback className="bg-primary text-xs font-semibold text-primary-foreground">{initials(name)}</AvatarFallback></Avatar>
          <span className="sr-only 2xl:not-sr-only 2xl:max-w-40 2xl:truncate">{name}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <DropdownMenuLabel>{name}<span className="block text-xs font-normal text-muted-foreground">{t(`role.${actor.role}`)}</span></DropdownMenuLabel>
        <DropdownMenuSeparator />
        {LANGS.map((l) => (
          <DropdownMenuItem key={l.id} onClick={() => setLang(l.id)} lang={l.id}><Check className={cn(lang !== l.id && "opacity-0")} />{l.label}</DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}><MoonStar />{t("theme.toggle")}</DropdownMenuItem>
        <DropdownMenuItem onClick={onLook}><Palette />{t("look.title")}</DropdownMenuItem>
        {session?.mode === "demo" ? (
          <DropdownMenuItem onClick={onReset}><RotateCcw />{t("demo.reset")}</DropdownMenuItem>
        ) : (
          <DropdownMenuItem onClick={() => call("/api/auth/sign-out", { method: "POST", body: "{}" }).finally(() => window.location.assign("/"))}><LogOut />{t("auth.signOut")}</DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function DemoBar() {
  const { t, all, actor, switchTo } = useApp();
  const pathname = usePath();
  const step = all && nextStep(all);
  if (!step) return null;
  const here = actor.role === step.actor.role && actor.id === step.actor.id && pathname === step.path.split(/[?#]/)[0];
  return (
    <div className="flex items-center gap-x-3 border-b bg-accent px-3 py-1.5 text-sm text-accent-foreground max-lg:min-h-12 max-lg:text-xs sm:px-4 lg:px-6 print:hidden" data-testid="demo-bar">
      <span className="rounded bg-primary px-1.5 py-0.5 text-xs font-medium text-primary-foreground">{t("demo.badge")}</span>
      <span className="min-w-0 max-lg:flex-1">{t("demo.next", { action: t(step.key, step.params) })}</span>
      {!here && (
        <Button variant="link" size="sm" className="h-7 px-0 has-[>svg]:px-0" onClick={() => switchTo(step.actor, step.path)}>
          {t("demo.go")}<ArrowRight />
        </Button>
      )}
    </div>
  );
}

function Bell() {
  const { t, state, actor, today } = useApp();
  const list = attention(state, actor, today);
  const total = list.reduce((n, w) => n + w.n, 0);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={t("bell.count", { n: total })}>
          <BellIcon />{total > 0 && <span aria-hidden className="absolute top-0.5 right-0.5 min-w-4 rounded-full bg-[#cf2436] px-1 text-center text-[0.625rem] leading-4 font-semibold text-white">{total > 99 ? "99+" : total}</span>}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-[70vh] w-80 max-w-[calc(100vw-1rem)]">
        <DropdownMenuLabel className="text-base">{t("bell.title")}</DropdownMenuLabel>
        {!list.length && <p className="flex items-center gap-2 px-2 py-4 text-sm text-muted-foreground"><CircleCheck aria-hidden className="size-5 text-success" />{t("bell.none")}</p>}
        {list.map((w) => <DropdownMenuItem key={w.key} asChild className="gap-3 py-2"><Link href={w.href}><Tag tone={w.urgent ? "red" : "blue"}>{w.n}</Tag><span className="flex-1">{t(w.key)}</span></Link></DropdownMenuItem>)}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function LanguageMenu() {
  const { t, lang, setLang } = useApp();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button variant="ghost" className="gap-1.5 px-2 max-lg:hidden"><Languages /><span className="sr-only">{t("lang.title")}: </span>{lang.toUpperCase()}</Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end">{LANGS.map((l) => <DropdownMenuItem key={l.id} onClick={() => setLang(l.id)} lang={l.id}><Check className={cn(lang !== l.id && "opacity-0")} />{l.label}</DropdownMenuItem>)}</DropdownMenuContent>
    </DropdownMenu>
  );
}

function LookPanel({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t } = useApp();
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 sm:max-w-md">
        <SheetHeader className="border-b pr-14"><SheetTitle className="text-lg">{t("look.title")}</SheetTitle><SheetDescription>{t("look.subtitle")}</SheetDescription></SheetHeader>
        <div className="flex-1 overflow-y-auto p-4"><LookOptions /></div>
        <SheetFooter className="border-t"><LookReset /></SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

export function SiteHeader() {
  const { t, state, all, actor, reset } = useApp();
  const router = useRouter();
  const pathname = usePath();
  const { resolvedTheme, setTheme } = useTheme();
  const [asking, setAsking] = useState(false);
  const [styling, setStyling] = useState(false);
  return (
    <>
      <header className="sticky top-0 z-20 flex h-(--header-height) shrink-0 items-center gap-1 border-b bg-card px-3 sm:px-4 lg:gap-2 lg:px-6 lg:[[data-header=static]_&]:static print:hidden">
        <SidebarTrigger className="-ml-1.5 size-9 max-lg:hidden" aria-label={t("nav.menu")} />
        {pathname === PATHS.chat ? <Button asChild variant="ghost" size="icon" className="-ml-2 lg:hidden"><Link href={PATHS.tickets} aria-label={t("chat.history")}><ArrowLeft /></Link></Button> : <span aria-hidden className="mr-1.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground lg:hidden"><Building2 className="size-4.5" /></span>}
        {/* The demo needs the room for choosing a role. */}
        <p className={cn("min-w-0 truncate font-semibold lg:hidden", all && "max-sm:sr-only")}>{actor.role === "manager" ? t("app.name") : state.settings.orgName}</p>
        <div className="flex shrink-0 grow justify-end lg:min-w-0 lg:shrink lg:justify-start"><Finder /></div>
        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
          <RoleSwitcher />
          {actor.role === "manager" && <div className="ml-1 max-lg:hidden"><CreateMenu /></div>}
          <LanguageMenu />
          <Button variant="ghost" size="icon" className="max-lg:hidden" aria-label={t("theme.toggle")} onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}><Sun className="dark:hidden" /><MoonStar className="hidden dark:block" /></Button>
          <Bell />
          <Button variant="ghost" size="icon" className="max-lg:hidden" aria-label={t("look.title")} onClick={() => setStyling(true)}><Palette /></Button>
          <UserMenu onReset={() => setAsking(true)} onLook={() => setStyling(true)} />
        </div>
      </header>
      <DemoBar />
      <LookPanel open={styling} onOpenChange={setStyling} />
      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("demo.resetTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("demo.resetText")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => { reset(); router.push("/dashboard"); toast.success(t("demo.restored")); }}>{t("demo.reset")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
