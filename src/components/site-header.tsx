"use client";

import { ArrowLeft, ArrowRight, Building2, Check, ChevronsUpDown, LogOut, MoonStar, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/client/app";
import { call } from "@/client/backends";
import { nextStep, waitingFor } from "@/client/next-step";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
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

function UserMenu({ onReset }: { onReset: () => void }) {
  const { t, state, actor, lang, setLang, session } = useApp();
  const { resolvedTheme, setTheme } = useTheme();
  const name = personOf(state, actor) || t(`role.${actor.role}`);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="h-10 gap-2 px-1.5 max-md:min-w-11" data-testid="user-menu">
          <Avatar className="h-8 w-8" aria-hidden><AvatarFallback className="bg-primary/10 text-xs font-medium text-primary">{initials(name)}</AvatarFallback></Avatar>
          <span className="sr-only lg:not-sr-only lg:max-w-40 lg:truncate">{name}</span>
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
    <div className="flex items-center gap-x-3 border-b bg-accent px-3 py-1.5 text-sm text-accent-foreground max-md:min-h-12 max-md:text-xs md:px-4 lg:px-6 print:hidden" data-testid="demo-bar">
      <span className="rounded bg-primary px-1.5 py-0.5 text-xs font-medium text-primary-foreground">{t("demo.badge")}</span>
      <span className="min-w-0 max-md:flex-1">{t("demo.next", { action: t(step.key, step.params) })}</span>
      {!here && (
        <Button variant="link" size="sm" className="h-7 px-0 has-[>svg]:px-0" onClick={() => switchTo(step.actor, step.path)}>
          {t("demo.go")}<ArrowRight />
        </Button>
      )}
    </div>
  );
}

export function SiteHeader() {
  const { t, state, actor, reset } = useApp();
  const router = useRouter();
  const pathname = usePath();
  const [asking, setAsking] = useState(false);
  return (
    <>
      <header className="flex h-(--header-height) shrink-0 items-center gap-2 border-b print:hidden max-md:sticky max-md:top-0 max-md:z-20 max-md:bg-card">
        <div className="flex w-full items-center gap-1 px-3 md:px-4 lg:gap-2 lg:px-6">
          <SidebarTrigger className="-ml-1 max-md:hidden" aria-label={t("nav.menu")} />
          <Separator orientation="vertical" className="mx-2 max-md:hidden data-[orientation=vertical]:h-4" />
          {pathname === PATHS.chat ? <Button asChild variant="ghost" size="icon" className="-ml-2 md:hidden"><Link href={PATHS.tickets} aria-label={t("chat.history")}><ArrowLeft /></Link></Button> : <Building2 aria-hidden className="mr-1 size-5 shrink-0 text-primary md:hidden" />}
          <p className="min-w-0 truncate text-base font-medium max-md:font-semibold">{actor.role === "manager" ? t("app.name") : state.settings.orgName}</p>
          <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
            <RoleSwitcher />
            <UserMenu onReset={() => setAsking(true)} />
          </div>
        </div>
      </header>
      <DemoBar />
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
