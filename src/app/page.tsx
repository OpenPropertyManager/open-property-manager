"use client";

import { BadgeCheck, Building2, ChevronRight, CodeXml, House, KeyRound, MessageSquare, Receipt, Route, ShieldAlert, UserCog, Wrench, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useApp } from "@/client/app";
import { SignIn } from "@/components/sign-in";
import type { Actor } from "@/core/types";
import type { Key } from "@/i18n/catalog";
import { LANGS } from "@/i18n/catalog";
import { Button } from "@/components/ui/button";
import { HOME_OF, PATHS } from "@/lib/paths";
import { REPO_URL } from "@/lib/project";

const ROLES: { actor: Actor; icon: typeof House; text: Key }[] = [
  { actor: { role: "tenant", id: "r1" }, icon: House, text: "land.tenant" },
  { actor: { role: "manager", id: "m1" }, icon: UserCog, text: "land.manager" },
  { actor: { role: "contractor", id: "c1" }, icon: Wrench, text: "land.contractor" },
];

const FEATURES: { icon: LucideIcon; title: Key; text: Key }[] = [
  { icon: MessageSquare, title: "land.f1t", text: "land.f1" }, { icon: Route, title: "land.f2t", text: "land.f2" }, { icon: KeyRound, title: "land.f3t", text: "land.f3" },
  { icon: Receipt, title: "land.f4t", text: "land.f4" }, { icon: ShieldAlert, title: "land.f5t", text: "land.f5" }, { icon: BadgeCheck, title: "land.f6t", text: "land.f6" },
];

export default function LandingPage() {
  const { t, lang, setLang, session, actor, switchTo, all } = useApp();
  const router = useRouter();
  const signedIn = session?.mode === "live" && session.actor;

  useEffect(() => {
    if (signedIn) router.replace(HOME_OF[actor.role]);
  }, [signedIn, actor.role, router]);

  // Open the contractor who has work waiting, if there is one.
  const target = (a: Actor): Actor => (a.role === "contractor" ? { ...a, id: all?.tickets.find((x) => x.status === "offered")?.contractorId ?? "c3" } : a);

  return (
    <main className="flex min-h-dvh flex-col px-4 py-6">
      <header className="mx-auto flex w-full max-w-4xl items-center justify-between">
        <span className="flex items-center gap-2 font-semibold"><Building2 className="size-5 text-primary" />{t("app.name")}</span>
        <div className="flex gap-1">
          {LANGS.map((l) => (
            <button key={l.id} type="button" lang={l.id} aria-label={`${l.id.toUpperCase()} ${l.label}`} aria-pressed={lang === l.id} onClick={() => setLang(l.id)} className={`min-h-9 min-w-9 rounded-md px-2 text-sm uppercase ${lang === l.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent"}`}>{l.id}</button>
          ))}
        </div>
      </header>

      {session?.mode === "live" ? (
        <div className="m-auto w-full max-w-sm py-10"><SignIn /></div>
      ) : (
        <div className="mx-auto w-full max-w-4xl py-10 md:py-16">
          <div className="mx-auto max-w-2xl text-center">
            <span className="inline-flex rounded-full bg-primary/10 px-3 py-1 text-sm font-medium text-primary">{t("land.kicker")}</span>
            <h1 className="mt-4 text-4xl font-bold tracking-tight text-balance md:text-5xl">{t("land.title")}</h1>
            <p className="mt-4 text-lg text-pretty text-muted-foreground">{t("land.text")}</p>
          </div>
          <h2 className="mt-10 mb-3 text-center text-sm font-medium text-muted-foreground">{t("land.choose")}</h2>
          <div className="grid gap-4 md:grid-cols-3">
            {ROLES.map(({ actor: a, icon: Icon, text }) => (
              <button
                key={a.role}
                type="button"
                disabled={!session}
                data-testid={`role-${a.role}`}
                onClick={() => switchTo(target(a), HOME_OF[a.role])}
                className="group flex items-start gap-4 rounded-xl border border-border bg-card p-5 text-left shadow-sm transition hover:border-primary hover:shadow-md disabled:cursor-wait md:flex-col"
              >
                <span className="rounded-full bg-primary/10 p-3"><Icon className="size-6 text-primary" /></span>
                <span className="flex-1">
                  <span className="flex items-center gap-1 text-lg font-semibold">{t(`role.${a.role}`)}<ChevronRight className="size-4 text-muted-foreground transition group-hover:translate-x-0.5" /></span>
                  <span className="mt-1 block text-sm text-muted-foreground">{t(text)}</span>
                </span>
              </button>
            ))}
          </div>
          <p className="mx-auto mt-8 max-w-2xl text-center text-sm text-muted-foreground">
            {t("land.note")} <Link className="font-medium text-primary underline underline-offset-4" href={PATHS.about}>{t("about.how")}</Link>
          </p>
          <section className="mt-16">
            <h2 className="text-center text-2xl font-bold tracking-tight">{t("land.features")}</h2>
            <div className="mt-8 grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map(({ icon: Icon, title, text }) => (
                <div key={title}><Icon aria-hidden className="size-6 text-primary" /><h3 className="mt-3 font-semibold">{t(title)}</h3><p className="mt-1 text-sm text-muted-foreground">{t(text)}</p></div>
              ))}
            </div>
            <div className="mt-10 flex flex-wrap justify-center gap-3">
              <Button asChild><a href={REPO_URL}><CodeXml />{t("land.github")}</a></Button>
              <Button asChild variant="outline"><a href={`${REPO_URL}#install`}>{t("land.docs")}</a></Button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
