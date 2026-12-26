"use client";

import { Building2, ChevronRight, House, KeyRound, UserCog, Wrench } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useApp } from "@/client/app";
import { SignIn } from "@/components/sign-in";
import type { Actor } from "@/core/types";
import type { Key } from "@/i18n/catalog";
import { LANGS } from "@/i18n/catalog";
import { HOME_OF, PATHS } from "@/lib/paths";
import { HELP_URL } from "@/lib/project";

const ROLES: { actor: Actor; icon: typeof House; text: Key }[] = [
  { actor: { role: "tenant", id: "r1" }, icon: House, text: "land.tenant" },
  { actor: { role: "manager", id: "m1" }, icon: UserCog, text: "land.manager" },
  { actor: { role: "contractor", id: "c1" }, icon: Wrench, text: "land.contractor" },
  { actor: { role: "owner", id: "o1" }, icon: KeyRound, text: "land.owner" },
];

/** The demo starts here. With a database this is the sign-in page. */
export default function StartPage() {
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
        <Link href={lang === "en" ? "/" : `/${lang}`} className="flex items-center gap-2 font-semibold"><Building2 className="size-5 text-primary" />{t("app.name")}</Link>
        <div className="flex gap-1">
          {LANGS.map((l) => (
            <button key={l.id} type="button" lang={l.id} aria-label={`${l.id.toUpperCase()} ${l.label}`} aria-pressed={lang === l.id} onClick={() => setLang(l.id)} className={`min-h-9 max-lg:min-h-11 min-w-9 rounded-md px-2 text-sm uppercase ${lang === l.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent"}`}>{l.id}</button>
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
          <div className="grid gap-4 md:grid-cols-2">
            {ROLES.map(({ actor: a, icon: Icon, text }) => (
              <button
                key={a.role}
                type="button"
                disabled={!session}
                data-testid={`role-${a.role}`}
                onClick={() => switchTo(target(a), HOME_OF[a.role])}
                className="group flex items-start gap-4 rounded-xl border border-border bg-card p-5 text-left shadow-sm transition hover:border-primary hover:shadow-md disabled:cursor-wait"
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
          {HELP_URL && <p className="mt-4 text-center"><a className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4" href={`${HELP_URL}?lang=${lang}`}>{t("land.help")}</a></p>}
        </div>
      )}
    </main>
  );
}
