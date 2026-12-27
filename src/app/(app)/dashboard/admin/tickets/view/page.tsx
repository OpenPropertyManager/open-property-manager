"use client";

import { ArrowLeft, Brain, Clock, MapPin, MessageSquare, Send, TriangleAlert, User, Wrench } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useApp } from "@/client/app";
import { TicketFiles } from "@/components/attachments";
import { Choice, Empty, Field, Info, StatusBadge, UrgencyBadge } from "@/components/bits";
import { ContractorAssignment } from "@/components/contractor-assignment";
import { FloorPlan } from "@/components/floor-plan";
import { FormDialog } from "@/components/form-dialog";
import { MessageBubble } from "@/components/message-bubble";
import { RecordPage } from "@/components/record-page";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { related, stalled } from "@/core/followup";
import { addressOf, needsTakeover, roomOf } from "@/core/text";
import type { Home, Ticket, Trade, Urgency } from "@/core/types";
import { adminHomePath, adminResidentPath, adminTicketPath, PATHS } from "@/lib/paths";

function CloseDialog({ ticket }: { ticket: Ticket }) {
  const { t, send, busy } = useApp();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="outline">{t("detail.closeTicket")}</Button></DialogTrigger>
      <DialogContent>
        <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await send({ type: "ticket.close", ticketId: ticket.id, reason })) setOpen(false); }}>
          <DialogHeader><DialogTitle>{t("detail.closeTicket")}</DialogTitle><DialogDescription>{ticket.id}</DialogDescription></DialogHeader>
          <Field id="reason" label={t("detail.closeReason")}><Input id="reason" required maxLength={280} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
          <DialogFooter><Button type="button" variant="outline" onClick={() => setOpen(false)}>{t("common.cancel")}</Button><Button type="submit" disabled={busy || !reason.trim()}>{t("detail.closeTicket")}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** A question that turns out to be a repair, or a first guess that was wrong. */
function KindOfWork({ ticket, home }: { ticket: Ticket; home: Home }) {
  const { t, say, send } = useApp();
  const [open, setOpen] = useState(false);
  const title = t(ticket.trade ? "detail.classify" : "detail.makeRepair");
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>{title}</Button>
      {open && (
        <FormDialog title={title} text={t("detail.classifyText")} onClose={() => setOpen(false)} onSave={(v) => send({ type: "ticket.classify", ticketId: ticket.id, trade: v("trade") as Trade, roomId: v("room") })}>
          <Field id="trade" label={t("detail.issue")}><Choice id="trade" initial={ticket.trade} options={(["plumbing", "heating", "electrical", "locks", "general"] as const).map((x) => [x, t(`trade.${x}`)])} /></Field>
          <Field id="room" label={t("detail.location")}><Choice id="room" initial={ticket.roomId} options={home.rooms.map((r) => [r.id, say(r.name)])} /></Field>
        </FormDialog>
      )}
    </>
  );
}

function Conversation({ ticket, resident }: { ticket: Ticket; resident: string }) {
  const { t, state, send, busy } = useApp();
  const [text, setText] = useState("");
  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2"><MessageSquare className="h-5 w-5" />{t("detail.conversation")}</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="max-h-[28rem] space-y-4 overflow-y-auto rounded-lg bg-background p-3" tabIndex={0} role="region" aria-label={t("detail.conversation")}>
          {ticket.messages.map((m) => <MessageBubble key={m.id} message={m} mine={m.from === "manager"} name={m.from === "tenant" ? resident : m.from === "manager" ? state.settings.orgName : t("role.agent")} />)}
        </div>
        {ticket.status !== "closed" && (
          <>
            <form className="flex items-end gap-2" onSubmit={async (e) => { e.preventDefault(); if (await send({ type: "ticket.reply", ticketId: ticket.id, text })) setText(""); }}>
              <Textarea rows={2} maxLength={1000} aria-label={t("detail.reply")} placeholder={t("detail.reply")} value={text} onChange={(e) => setText(e.target.value)} />
              <Button type="submit" className="h-11" aria-label={t("chat.send")} disabled={busy || !text.trim()}><Send /></Button>
            </form>
            <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              {ticket.human ? t("detail.human") : t("detail.replyNote")}
              {ticket.human && <Button variant="outline" size="sm" disabled={busy} onClick={() => send({ type: "ticket.handback", ticketId: ticket.id })}>{t("detail.handback")}</Button>}
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}

/** Before sending someone: was this repaired before, and do the neighbours have the same problem? */
function Related({ ticket, now }: { ticket: Ticket; now: string }) {
  const { t, say, state, date } = useApp();
  const found = related(state, ticket, now);
  const groups = ([["rel.building", found.building], ["rel.home", found.home]] as const).filter(([, list]) => list.length);
  if (!groups.length) return null;
  return (
    <Card className="gap-3">
      <CardHeader><CardTitle>{t("rel.title")}</CardTitle></CardHeader>
      <CardContent className="grid gap-6 md:grid-cols-2">
        {groups.map(([key, list]) => (
          <div key={key}>
            <h2 className="mb-1 text-sm font-medium">{t(key)}</h2>
            <ul className="divide-y">
              {list.slice(0, 5).map((x) => {
                const at = state.homes.find((h) => h.id === x.homeId);
                return <li key={x.id}><Link href={adminTicketPath(x.id)} className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 rounded-md py-2 hover:bg-accent"><span className="flex-1">{say(x.title)}<span className="block text-sm text-muted-foreground">{x.id} · {date(x.createdAt)}{key === "rel.building" && at && ` · ${addressOf(at)}`}</span></span><StatusBadge ticket={x} /></Link></li>;
              })}
            </ul>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function TicketDetails({ ticketId }: { ticketId: string }) {
  const { t, say, state, send, busy, ago, time } = useApp();
  const ticket = state.tickets.find((x) => x.id === ticketId);
  const resident = state.residents.find((r) => r.id === ticket?.residentId);
  const home = state.homes.find((h) => h.id === ticket?.homeId);
  if (!ticket || !home) return <Empty>{t("detail.notFound")}<div className="mt-4"><Button asChild><Link href={PATHS.admin.tickets}>{t("detail.back")}</Link></Button></div></Empty>;
  const room = roomOf(home, ticket.roomId);
  const now = new Date().toISOString();
  const Icon = ticket.trade ? Wrench : MessageSquare;
  const stall = stalled(ticket, now, state.settings.timeZone);

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2 self-start lg:hidden"><Link href={PATHS.admin.tickets}><ArrowLeft />{t("detail.back")}</Link></Button>
      <div className="flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-xs max-md:p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-center gap-4"><span className="tile tint-blue size-12! max-md:hidden"><Icon aria-hidden className="size-6" /></span><div className="min-w-0 space-y-1.5">
          <h1 className="text-2xl font-bold tracking-tight">{say(ticket.title)}</h1>
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">{ticket.id}<StatusBadge ticket={ticket} />{ticket.trade && <UrgencyBadge urgency={ticket.urgency} />}{ticket.reopened > 0 && <span className="font-medium text-destructive">{t("detail.reopened", { n: ticket.reopened })}</span>}</p>
        </div></div>
        {ticket.status !== "closed" && (
          <div className="flex flex-wrap items-center gap-2">
            {ticket.status === "awaiting_approval" && ticket.trade && ticket.acknowledged && (
              <Select value={ticket.urgency} disabled={busy} onValueChange={(u) => send({ type: "ticket.urgency", ticketId: ticket.id, urgency: u as Urgency })}>
                <SelectTrigger className="w-40" aria-label={t("detail.changeUrgency")}><SelectValue /></SelectTrigger>
                <SelectContent>{(["emergency", "urgent", "routine"] as const).map((u) => <SelectItem key={u} value={u}>{t(`urgency.${u}`)}</SelectItem>)}</SelectContent>
              </Select>
            )}
            {ticket.status === "awaiting_approval" && ticket.acknowledged && (ticket.trade || !ticket.invoiceId) && <KindOfWork ticket={ticket} home={home} />}
            <CloseDialog ticket={ticket} />
          </div>
        )}
        {ticket.status === "closed" && <Button variant="outline" disabled={busy} onClick={() => send({ type: "ticket.reopen", ticketId: ticket.id })}>{t("detail.reopen")}</Button>}
      </div>

      {needsTakeover(ticket) && (
        <div role="alert" className="flex flex-col gap-3 rounded-xl border-2 border-destructive bg-red-50 p-4 text-red-950 sm:flex-row sm:items-center sm:justify-between dark:bg-red-950 dark:text-red-50">
          <p className="flex items-center gap-2 font-semibold"><TriangleAlert className="shrink-0" />{t("detail.emergency")}</p>
          <Button variant="destructive" disabled={busy} onClick={() => send({ type: "ticket.acknowledge", ticketId: ticket.id })}>{t("detail.takeOver")}</Button>
        </div>
      )}
      {ticket.status === "intake" && <p className="rounded-xl border bg-accent p-4 text-accent-foreground">{t("detail.intake")}</p>}
      {!ticket.trade && !ticket.invoiceId && ticket.status === "awaiting_approval" && <p className="rounded-xl border bg-accent p-4 text-accent-foreground">{t("detail.question")}</p>}
      {stall && <p className="flex items-center gap-2 rounded-xl border border-yellow-600 bg-yellow-50 p-4 text-yellow-950 dark:bg-yellow-950 dark:text-yellow-50"><Clock aria-hidden className="size-5 shrink-0" />{t(stall)}</p>}
      {ticket.status === "awaiting_tenant" && (
        <div className="flex flex-col gap-3 rounded-xl border bg-accent p-4 text-accent-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>{t(resident ? "detail.confirmText" : "detail.confirmEmpty")}</p>
          <div className="flex shrink-0 flex-wrap gap-2"><Button size="sm" disabled={busy} onClick={() => send({ type: "ticket.confirm", ticketId: ticket.id, solved: true })}>{t("detail.solved")}</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => send({ type: "ticket.confirm", ticketId: ticket.id, solved: false })}>{t("detail.notSolved")}</Button></div>
        </div>
      )}
      {ticket.invoiceId && !ticket.trade && ticket.status === "awaiting_approval" && <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-accent p-4 text-accent-foreground"><p>{say(ticket.description)}</p><Button asChild><Link href={PATHS.admin.invoices}>{t("ainv.answer")}</Link></Button></div>}

      <div className="grid items-start gap-6 @4xl/main:grid-cols-[3fr_2fr]">
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><User className="h-5 w-5" />{t("detail.overview")}</CardTitle></CardHeader>
          <CardContent className="space-y-5">
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
              <Info label={t("col.resident")}>{resident ? <Link href={adminResidentPath(resident.id)} className="tap underline-offset-4 hover:underline">{resident.name}</Link> : t("homes.vacant")}{resident?.phone && <a href={`tel:${resident.phone.replace(/[^+\d]/g, "")}`} className="tap block! text-sm font-normal text-muted-foreground underline-offset-4 hover:underline">{resident.phone}</a>}</Info>
              <Info label={t("col.home")}><Link href={adminHomePath(home.id)} className="tap underline-offset-4 hover:underline">{addressOf(home)}</Link><span className="block text-sm font-normal text-muted-foreground">{home.postalCode} {home.city}</span></Info>
              {ticket.trade && <Info label={t("detail.issue")}>{t(`trade.${ticket.trade}`)}</Info>}
              {ticket.estimate && <Info label={t("detail.estimate")}>€{ticket.estimate[0]}–{ticket.estimate[1]}</Info>}
              <Info label={t("col.created")}>{ago(ticket.createdAt)}</Info>
              <Info label={t("detail.updated")}>{ago(ticket.updatedAt)}</Info>
            </div>
            <div className="space-y-3">
              <h2 className="flex items-center gap-2 font-semibold"><Brain className="h-5 w-5" />{t("detail.analysis")}</h2>
              <div><p className="mb-1 text-sm font-medium">{t("detail.report")}</p><p className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm dark:border-blue-900 dark:bg-blue-950">{say(ticket.description)}</p></div>
              {ticket.why && <div><p className="mb-1 text-sm font-medium">{t("detail.why")}</p><p className="rounded-lg border border-purple-200 bg-purple-50 p-3 text-sm dark:border-purple-900 dark:bg-purple-950">{say(ticket.why)}</p></div>}
            </div>
          </CardContent>
        </Card>
        {ticket.trade && (
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><MapPin className="h-5 w-5" />{t("detail.location")}{room && <span className="font-normal text-muted-foreground">{say(room.name)}</span>}</CardTitle></CardHeader>
            <CardContent><FloorPlan home={home} selected={ticket.roomId} /></CardContent>
          </Card>
        )}
      </div>

      {ticket.trade && <Related ticket={ticket} now={now} />}
      {ticket.trade && <ContractorAssignment key={`${ticket.id}-${ticket.reopened}-${ticket.declinedBy.length}`} ticket={ticket} home={home} />}

      <div className="grid items-start gap-6 @4xl/main:grid-cols-[3fr_2fr]">
        {resident && <Conversation ticket={ticket} resident={resident.name} />}
        <div className="space-y-6">
        <TicketFiles ticket={ticket} />
        <Card>
          <CardHeader><CardTitle>{t("detail.history")}</CardTitle></CardHeader>
          <CardContent>
            <ol className="ml-1.5 border-l-2 text-sm">
              {ticket.events.map((e, i) => <li key={i} className="relative pb-5 pl-5 last:pb-0 before:absolute before:top-1 before:-left-[0.4375rem] before:size-3 before:rounded-full before:border-2 before:border-card before:bg-primary"><span className="font-medium">{t(`role.${e.by}`)}</span>: {say(e.text)}<span className="block text-xs text-muted-foreground">{time(e.at)}</span></li>)}
            </ol>
          </CardContent>
        </Card>
        </div>
      </div>
    </div>
  );
}

export default function AdminTicketPage() {
  return <RecordPage>{(id) => <TicketDetails ticketId={id} />}</RecordPage>;
}
