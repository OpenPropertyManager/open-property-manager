"use client";

import { ImagePlus, Loader2, MessageSquare, Send, Star, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/client/app";
import { AppError } from "@/client/backends";
import { shrinkImage } from "@/client/image";
import { useStartChat } from "@/client/use-start-chat";
import { TicketFiles } from "@/components/attachments";
import { Empty, StatusBadge, UrgencyBadge } from "@/components/bits";
import { FloorPlan } from "@/components/floor-plan";
import { MessageBubble } from "@/components/message-bubble";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { SOMEWHERE_ELSE, STARTERS } from "@/core/agent";
import { roomOf } from "@/core/text";
import type { QuickReply, Said, Ticket } from "@/core/types";
import { PATHS } from "@/lib/paths";
import { cn, telLink } from "@/lib/utils";

const MAX_PHOTO = 160_000; // characters; keeps the browser demo well under its storage limit

function Review({ ticket }: { ticket: Ticket }) {
  const { t, say, state, send, busy } = useApp();
  const d = ticket.draft;
  if (!d?.ready) return null;
  const room = d.kind === "repair" ? roomOf(state.homes[0], d.roomId) : undefined;
  return (
    <section className="rounded-xl border-2 border-primary bg-card p-4 shadow-sm" aria-label={t(d.kind === "repair" ? "chat.review" : "chat.reviewInvoice")}>
      <h2 className="font-semibold">{t(d.kind === "repair" ? "chat.review" : "chat.reviewInvoice")}</h2>
      {d.kind === "repair" ? (
        <div className="mt-2 space-y-1">
          <p className="flex flex-wrap items-center gap-2 font-medium">{say(d.title)}{room && <span className="text-muted-foreground">{say(room.name)}</span>}<UrgencyBadge urgency={d.urgency} /></p>
          <p className="text-sm text-muted-foreground">{d.description}</p>
        </div>
      ) : (
        <p className="mt-2 text-sm"><span className="font-medium">{d.invoiceId}</span>: {d.reason}</p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button disabled={busy} onClick={() => send({ type: "ticket.submit", ticketId: ticket.id })}>{t("chat.sendRequest")}</Button>
        <Button disabled={busy} variant="outline" onClick={() => send({ type: "ticket.discard", ticketId: ticket.id })}>{t("chat.discard")}</Button>
      </div>
    </section>
  );
}

function Verify({ ticket }: { ticket: Ticket }) {
  const { t, state, send, busy } = useApp();
  const [stars, setStars] = useState(0);
  if (ticket.status !== "awaiting_tenant") return null;
  const name = state.contractors.find((c) => c.id === ticket.contractorId)?.name ?? "";
  const verify = (solved: boolean) => send({ type: "ticket.verify", ticketId: ticket.id, solved, ...(stars && { rating: stars }) });
  return (
    <section className="rounded-xl border-2 border-primary bg-card p-4 shadow-sm" aria-label={t("chat.solvedQ")}>
      <h2 className="font-semibold">{t("chat.solvedQ")}</h2>
      <fieldset className="mt-3">
        <legend className="text-sm text-muted-foreground">{t("chat.rate", { name })} ({t("common.optional")})</legend>
        <div className="mt-1 flex">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" aria-label={t("chat.stars", { n })} aria-pressed={stars === n} onClick={() => setStars(stars === n ? 0 : n)} className="rounded p-1.5 focus-visible:ring-2 focus-visible:ring-ring">
              <Star className={cn("size-7", n <= stars ? "fill-yellow-400 text-yellow-600" : "text-muted-foreground")} />
            </button>
          ))}
        </div>
      </fieldset>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button disabled={busy} onClick={() => verify(true)}>{t("chat.solvedYes")}</Button>
        <Button disabled={busy} variant="outline" onClick={() => verify(false)}>{t("chat.solvedNo")}</Button>
      </div>
    </section>
  );
}

export function Chat({ ticketId }: { ticketId?: string }) {
  const { t, say, state, session, send, busy } = useApp();
  const { start } = useStartChat();
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState<string>();
  const [sending, setSending] = useState<Said>();
  const bottom = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const ticket = state.tickets.find((x) => x.id === ticketId);
  const count = ticket?.messages.length ?? 0;

  const toNewest = () => {
    // On a phone the whole page scrolls, with the message box stuck to the bottom: only its very end is free of that box.
    if (window.matchMedia("(max-width: 767px)").matches) window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "smooth" });
    else bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  };
  useEffect(() => { if (count || sending) toNewest(); }, [count, sending, ticket?.draft?.ready]);

  if (ticketId && !ticket) return <Empty>{t("chat.notFound")} <Link className="font-medium text-primary underline" href={PATHS.tickets}>{t("chat.history")}</Link></Empty>;

  const deliver = async (said: Said) => {
    setSending(said);
    const ok = ticket ? Boolean(await send({ type: "ticket.say", ticketId: ticket.id, ...said })) : await start(said);
    setSending(undefined);
    if (!ok) return;
    setText("");
    setPhoto(undefined);
  };
  const reply = (q: QuickReply) => deliver(typeof q === "string" ? { text: q } : { text: say(q), choice: q.k });

  const home = state.homes[0];
  const draft = ticket?.draft;
  const pickRoom = !busy && draft?.kind === "repair" && !draft.roomId && !draft.elsewhere && home;
  const quick = ticket ? (pickRoom ? [] : ticket.quickReplies) : STARTERS;
  const nameOf = (from: string) => (from === "tenant" ? (state.residents[0]?.name ?? "") : from === "manager" ? state.settings.orgName : t("role.agent"));

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col bg-background max-lg:min-h-0 max-lg:flex-1 lg:h-[calc(100dvh-13rem)] lg:min-h-[26rem] lg:overflow-hidden lg:rounded-xl lg:border lg:border-border lg:shadow-sm">
      {ticket && (
        <div className="flex flex-wrap items-center gap-2 border-b bg-card px-4 py-2.5 max-lg:sticky max-lg:top-(--header-height) max-lg:z-10 max-lg:px-3 max-lg:py-2">
          <h1 className="mr-auto font-semibold">{say(ticket.title)} <span className="font-normal text-muted-foreground">{ticket.id}</span></h1>
          <StatusBadge ticket={ticket} />
          {ticket.trade && <UrgencyBadge urgency={ticket.urgency} />}
        </div>
      )}
      <div className="flex-1 space-y-4 p-3 lg:overflow-y-auto lg:p-6" role="log" aria-live="polite" aria-label={t("detail.conversation")} tabIndex={0} onLoadCapture={toNewest /* a photo makes the conversation longer once it is loaded */}>
        {!ticket && !sending && (
          <div className="flex h-full flex-col items-center justify-center p-4 text-center">
            <MessageSquare className="mb-4 h-12 w-12 text-muted-foreground opacity-50" />
            <h1 className="mb-2 text-lg font-semibold tracking-tight">{t("chat.empty")}</h1>
            <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">{t("chat.emptyText")}</p>
          </div>
        )}
        {ticket?.messages.map((m) => <MessageBubble key={m.id} message={m} mine={m.from === "tenant"} name={nameOf(m.from)} />)}
        {sending && <MessageBubble mine name={nameOf("tenant")} message={{ id: -1, at: new Date().toISOString(), from: "tenant", text: sending.text, photo: sending.photo }} />}
        {sending && !ticket?.human && (
          <div className="flex w-fit items-center gap-2 rounded-2xl rounded-tl-sm border bg-card p-3 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />{t("agent.typing")}</div>
        )}
        {pickRoom && (
          <div className="max-w-md rounded-xl border bg-card p-3">
            <p className="mb-2 text-sm font-medium">{t("chat.pickRoom")}</p>
            <FloorPlan home={home} showAssets={false} onPick={(id) => { const r = home.rooms.find((x) => x.id === id)!; void reply(r.name); }} />
            <Button variant="outline" size="sm" className="mt-3 max-lg:h-10" onClick={() => void reply({ k: SOMEWHERE_ELSE })}>{t("room.elsewhere")}</Button>
          </div>
        )}
        {ticket && ticket.status !== "intake" && !sending && <div className="max-w-md rounded-xl border bg-card p-3"><TicketFiles ticket={ticket} plain /></div>}
        {ticket && !sending && <Review ticket={ticket} />}
        {ticket && !sending && <Verify ticket={ticket} />}
        <div ref={bottom} />
      </div>

      <div className="shrink-0 border-t border-border bg-card p-3 shadow-sm max-lg:sticky max-lg:bottom-0 max-lg:z-10 max-lg:pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:p-4">
        {ticket?.status === "closed" ? (
          <div className="rounded-xl border-2 border-dashed border-border/60 bg-muted/40 p-4 text-center">
            <p className="font-semibold">{t("chat.closed")}</p>
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              <Button asChild size="sm"><Link href={PATHS.chat}>{t("chat.startNew")}</Link></Button>
              <Button asChild size="sm" variant="outline"><Link href={PATHS.tickets}>{t("chat.history")}</Link></Button>
            </div>
          </div>
        ) : (
          <div className="mx-auto w-full max-w-4xl">
            {!sending && quick.length > 0 && (
              <div className="no-scrollbar mb-3 flex gap-2 max-lg:-mx-3 max-lg:overflow-x-auto max-lg:px-3 lg:flex-wrap">
                {quick.map((q, i) => <Button key={i} variant="outline" size="sm" className="h-auto min-h-9 max-w-full rounded-2xl max-lg:max-w-[80vw] lg:shrink py-1.5 text-left whitespace-normal" disabled={busy} onClick={() => void reply(q)}>{say(q)}</Button>)}
              </div>
            )}
            {photo && (
              <div className="relative mb-3 w-fit">
                {/* eslint-disable-next-line @next/next/no-img-element -- local data URL */}
                <img src={photo} alt={t("chat.photoAlt")} className="h-20 rounded-lg border" />
                <Button size="icon" variant="secondary" aria-label={t("chat.removePhoto")} className="absolute -top-2 -right-2 size-7 rounded-full" onClick={() => setPhoto(undefined)}><X /></Button>
              </div>
            )}
            <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim() || photo) void deliver({ text, photo }); }}>
              <input
                ref={file} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" tabIndex={-1}
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  try { setPhoto(await shrinkImage(f, 1000, MAX_PHOTO)); } catch (err) { toast.error(t(err instanceof AppError ? err.key : "error.image")); }
                }}
              />
              <Button type="button" variant="outline" className="h-11 px-3" aria-label={t("chat.attach")} disabled={busy} onClick={() => file.current?.click()}><ImagePlus /></Button>
              <Textarea
                rows={1} value={text} maxLength={1000} disabled={busy} aria-label={t("chat.placeholder")} placeholder={t(ticket?.human ? "chat.placeholderHuman" : "chat.placeholder")}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}
                className="max-h-32 min-h-11 resize-none max-lg:max-h-24 bg-background"
              />
              <Button type="submit" className="h-11 px-4" aria-label={t("chat.send")} disabled={busy || (!text.trim() && !photo)}><Send /></Button>
            </form>
            <p className="mt-2 text-xs max-lg:mt-1.5 max-lg:text-[0.6875rem] max-lg:leading-tight text-muted-foreground">{t(session?.mode === "live" ? "chat.dangerLive" : "chat.danger")}{state.settings.emergencyPhone && <> {t("chat.emergencyPhone")} <a className="-my-4 inline-block py-4 font-medium whitespace-nowrap underline underline-offset-2" href={telLink(state.settings.emergencyPhone)}>{state.settings.emergencyPhone}</a></>}</p>
          </div>
        )}
      </div>
    </div>
  );
}
