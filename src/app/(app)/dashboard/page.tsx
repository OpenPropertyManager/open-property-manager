"use client";

import { Loader2, MapPin, MessageSquare, Plus, Receipt, Send, Ticket } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useApp } from "@/client/app";
import { useStartChat } from "@/client/use-start-chat";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { STARTERS } from "@/core/agent";
import { PATHS } from "@/lib/paths";

export default function DashboardPage() {
  const { t, say, state, busy } = useApp();
  const { start, startWith } = useStartChat();
  const [text, setText] = useState("");
  const name = state.residents[0]?.name.split(" ")[0] ?? "";
  const actions = [
    { href: PATHS.chat, icon: Plus, label: t("home.new") },
    { href: PATHS.tickets, icon: Ticket, label: t("home.existing") },
    { href: PATHS.myHome, icon: MapPin, label: t("home.plan") },
    { href: PATHS.invoices, icon: Receipt, label: t("home.invoice") },
  ];

  return (
    <div className="flex flex-1 flex-col items-center justify-center px-1 py-6 sm:px-4">
      <div className="w-full max-w-2xl">
        <div className="mb-10 space-y-3 text-center">
          <div className="mx-auto mb-2 flex w-fit items-center justify-center rounded-full bg-primary/10 p-3"><MessageSquare className="h-8 w-8 text-primary" /></div>
          <h1 className="text-3xl leading-tight font-bold tracking-tight">{t("home.welcome", { name })}</h1>
          <p className="mx-auto max-w-xl text-lg text-muted-foreground">{t("home.subtitle")}</p>
        </div>

        <div className="mb-8 grid grid-cols-1 gap-3 md:grid-cols-2">
          {actions.map(({ href, icon: Icon, label }) => (
            <Button key={href} asChild size="lg" variant="secondary" className="w-full justify-start gap-3 p-4 shadow-sm transition-shadow hover:shadow-md">
              <Link href={href}><Icon className="opacity-80" />{label}</Link>
            </Button>
          ))}
        </div>

        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void start({ text }); }}>
          <Input aria-label={t("home.placeholder")} placeholder={t("home.placeholder")} value={text} maxLength={1000} disabled={busy} onChange={(e) => setText(e.target.value)} className="h-12 bg-background text-base" />
          <Button type="submit" disabled={!text.trim() || busy} aria-label={t("chat.send")} className="h-12 px-4">{busy ? <Loader2 className="animate-spin" /> : <Send />}</Button>
        </form>

        <p className="mt-6 mb-2 text-sm text-muted-foreground">{t("home.try")}</p>
        <div className="flex flex-wrap gap-2">
          {STARTERS.map((q, i) => (
            <Button key={i} variant="outline" size="sm" className="h-auto min-h-9 rounded-full py-1.5 text-left whitespace-normal" disabled={busy} onClick={() => void startWith(q)}>{say(q)}</Button>
          ))}
        </div>
        <p className="mt-6 text-center text-sm text-muted-foreground"><DangerNote /></p>
      </div>
    </div>
  );
}

function DangerNote() {
  const { t, session } = useApp();
  return <>{t(session?.mode === "live" ? "chat.dangerLive" : "chat.danger")}</>;
}
