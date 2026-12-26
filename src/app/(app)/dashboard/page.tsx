"use client";

import { ChevronRight, Loader2, MapPin, MessageSquare, PenLine, Plus, Receipt, Send, Ticket } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useApp } from "@/client/app";
import { toSign } from "@/client/next-step";
import { useStartChat } from "@/client/use-start-chat";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { STARTERS } from "@/core/agent";
import { PATHS } from "@/lib/paths";

export default function DashboardPage() {
  const { t, say, state, actor, busy } = useApp();
  const { start, startWith } = useStartChat();
  const [text, setText] = useState("");
  const name = state.residents[0]?.name.split(" ")[0] ?? "";
  const actions = [
    { href: PATHS.chat, icon: Plus, label: t("home.new") },
    { href: PATHS.tickets, icon: Ticket, label: t("home.existing") },
    { href: PATHS.myHome, icon: MapPin, label: t("home.plan") },
    { href: PATHS.invoices, icon: Receipt, label: t("home.invoice") },
  ];

  const todo = [{ n: toSign(state, actor.id), key: "sign.todo" as const, href: PATHS.documents }].filter((x) => x.n > 0);

  return (
    <div className="flex flex-1 flex-col items-center justify-center sm:px-4 md:py-6">
      <div className="flex w-full max-w-2xl flex-col">
        <div className="mb-6 space-y-3 text-center max-md:space-y-1.5 max-md:text-left md:mb-10">
          <div className="mx-auto mb-2 hidden w-fit md:flex items-center justify-center rounded-full bg-primary/10 p-3"><MessageSquare className="h-8 w-8 text-primary" /></div>
          <h1 className="text-2xl leading-tight font-bold md:text-3xl tracking-tight">{t("home.welcome", { name })}</h1>
          <p className="mx-auto max-w-xl text-muted-foreground md:text-lg">{t("home.subtitle")}</p>
        </div>

        <div className="mb-8 grid grid-cols-2 gap-3 max-md:order-last max-md:mt-6 max-md:mb-0 max-md:gap-2">
          {actions.map(({ href, icon: Icon, label }) => (
            <Button key={href} asChild size="lg" variant="outline" className="h-auto min-h-12 w-full justify-start gap-3 p-3.5 text-left whitespace-normal transition-colors hover:border-primary max-lg:h-auto max-lg:min-h-14 max-md:p-3">
              <Link href={href}><span className="tile tint-blue"><Icon className="size-4.5" /></span>{label}</Link>
            </Button>
          ))}
        </div>

        {todo.map((x) => <Link key={x.key} href={x.href} className="mb-4 flex min-h-12 items-center gap-3 rounded-lg border-2 border-primary bg-card px-4 py-2 font-medium outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"><PenLine aria-hidden className="size-5 text-primary" /><span className="flex-1">{t(x.key)} ({x.n})</span><ChevronRight aria-hidden className="size-4 text-muted-foreground" /></Link>)}

        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void start({ text }); }}>
          <Input aria-label={t("home.placeholder")} placeholder={t("home.placeholder")} value={text} maxLength={1000} disabled={busy} onChange={(e) => setText(e.target.value)} className="h-12 bg-card text-base max-lg:h-12 md:bg-background" />
          <Button type="submit" disabled={!text.trim() || busy} aria-label={t("chat.send")} className="h-12 px-4 max-lg:h-12">{busy ? <Loader2 className="animate-spin" /> : <Send />}</Button>
        </form>

        <p className="mt-6 mb-2 text-sm text-muted-foreground">{t("home.try")}</p>
        <div className="flex flex-wrap gap-2 no-scrollbar max-md:-mx-3 max-md:flex-nowrap max-md:overflow-x-auto max-md:px-3">
          {STARTERS.map((q, i) => (
            <Button key={i} variant="outline" size="sm" className="h-auto min-h-9 max-lg:h-auto max-lg:min-h-11 rounded-full py-1.5 text-left whitespace-normal max-md:max-w-[75vw]" disabled={busy} onClick={() => void startWith(q)}>{say(q)}</Button>
          ))}
        </div>
        <p className="mt-6 text-sm text-muted-foreground md:text-center"><DangerNote /></p>
      </div>
    </div>
  );
}

function DangerNote() {
  const { t, session } = useApp();
  return <>{t(session?.mode === "live" ? "chat.dangerLive" : "chat.danger")}</>;
}
