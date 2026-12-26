"use client";

import { MapPin, Phone, Star, Target } from "lucide-react";
import { useState } from "react";
import { useApp } from "@/client/app";
import { toCents, fromCents } from "@/client/money";
import { Empty, Field, PageHeader, StatCard, StatusBadge, Tag, UrgencyBadge } from "@/components/bits";
import { FormDialog } from "@/components/form-dialog";
import { FloorPlan } from "@/components/floor-plan";
import { FileButton, TicketFiles, useChosen } from "@/components/attachments";
import { JobForms } from "@/components/job-forms";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { FILE_TYPES } from "@/core/papers";
import { addressOf, ratingOf, roomOf, SLOTS, slotText } from "@/core/text";
import type { Bill, Contractor, Ticket } from "@/core/types";
import { pictureUrl } from "@/lib/paths";
import { cn } from "@/lib/utils";

function MyBills() {
  const { t, state, money, date, send } = useApp();
  const store = useChosen();
  const [fixing, setFixing] = useState<Bill>();
  if (!state.bills.length) return null;
  return (
    <Card>
      <CardHeader><CardTitle className="text-lg"><h2>{t("jobs.bills")}</h2></CardTitle></CardHeader>
      <CardContent>
        <ul className="divide-y">
          {[...state.bills].sort((a, b) => b.at.localeCompare(a.at)).map((b) => (
            <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
              <span><span className="font-medium">{b.reference}</span> · <span className="tabular-nums">{money(b.cents)}</span><span className="block text-muted-foreground">{b.ticketId} · {date(b.at)}</span>{b.reason && <span className="block">“{b.reason}”</span>}</span>
              <span className="flex flex-wrap items-center gap-2">{b.file && <FileButton file={b.file} name={b.reference} label={t("file.billOpen", { id: b.reference })} />}<Tag tone={b.status === "rejected" ? "red" : b.status === "paid" ? "green" : "blue"}>{t(`billStatus.${b.status}`)}</Tag>{(b.status === "rejected" || b.status === "review") && <Button size="sm" variant="outline" aria-label={`${t("jobs.correct")}: ${b.reference}`} onClick={() => setFixing(b)}>{t("jobs.correct")}</Button>}</span>
            </li>
          ))}
        </ul>
      </CardContent>
      {fixing && (
        <FormDialog title={t("jobs.correct")} text={fixing.reason} onClose={() => setFixing(undefined)} onSave={async (v, form) => { const file = await store(form.get("file")); return file !== null && send({ type: "bill.correct", billId: fixing.id, cents: toCents(v("cents")), reference: v("reference"), file }); }}>
          <Field id="cents" label={t("jobs.amount")}><Input id="cents" name="cents" required inputMode="decimal" pattern="[0-9.,]+" defaultValue={fromCents(fixing.cents)} /></Field>
          <Field id="reference" label={t("jobs.reference")}><Input id="reference" name="reference" required maxLength={40} defaultValue={fixing.reference} /></Field>
          <Field id="bill-file" label={`${t("file.bill")} (${t("common.optional")})`} help={fixing.file && t("file.billKeep")}><Input id="bill-file" name="file" type="file" accept={FILE_TYPES.join(",")} /></Field>
        </FormDialog>
      )}
    </Card>
  );
}

function JobCard({ job, me }: { job: Ticket; me: Contractor }) {
  const { t, say, state, lang } = useApp();
  const home = state.homes.find((h) => h.id === job.homeId);
  const resident = state.residents.find((r) => r.id === job.residentId);
  const bill = state.bills.find((b) => b.ticketId === job.id);
  if (!home) return null;
  const active = job.status === "offered" || job.status === "accepted";
  return (
    <Card id={job.id} className="scroll-mt-20">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2 text-lg"><h2>{say(job.title)}</h2><StatusBadge ticket={job} /><UrgencyBadge urgency={job.urgency} /></CardTitle>
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><MapPin className="size-4" />{addressOf(home)}, {home.postalCode} {home.city}{job.roomId && ` · ${say(roomOf(home, job.roomId)?.name)}`} · {job.id}</p>
      </CardHeader>
      <CardContent className={cn("grid items-start gap-6", active && "@4xl/main:grid-cols-[3fr_2fr]")}>
        <div className="space-y-4">
          <p>“{say(job.description)}”</p>
          {job.slotId && job.status !== "closed" && <p className="rounded-lg bg-accent p-3 text-accent-foreground"><span className="font-medium">{t("jobs.visit")}:</span> {say(slotText(job.slotId, job.visitOn))}</p>}
          {resident && <p className="flex items-center gap-2 text-sm"><Phone className="size-4 text-muted-foreground" />{t("jobs.contact")}: {resident.name}, {resident.phone}</p>}
          {job.messages.length > 0 && (
            <div><p className="mb-2 text-sm font-medium">{t("jobs.photos")}</p><div className="flex flex-wrap gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- local data URLs */}
              {job.messages.map((m) => <img key={m.id} src={pictureUrl(m.photo!, lang)} alt={t("chat.photoAlt")} className="h-32 rounded-lg border" />)}
            </div></div>
          )}
          {job.status !== "offered" || job.files?.length ? <TicketFiles ticket={job} plain /> : null}
          <JobForms job={job} me={me} />
          {job.status === "awaiting_tenant" && <p className="rounded-lg bg-accent p-3 text-accent-foreground">{t("jobs.waiting")}</p>}
          {job.status === "closed" && bill && <p className="text-sm text-muted-foreground">{t("jobs.closed", { status: t(`billStatus.${bill.status}`).toLowerCase() })}</p>}
        </div>
        {active && <FloorPlan home={home} selected={job.roomId} />}
      </CardContent>
    </Card>
  );
}

function Availability({ me }: { me: Contractor }) {
  const { t, say, send, busy } = useApp();
  return (
    <Card>
      <CardHeader><CardTitle className="text-lg"><h2>{t("jobs.slots")}</h2></CardTitle><p className="text-sm text-muted-foreground">{t("jobs.slotsText")}</p></CardHeader>
      <CardContent className="grid gap-x-4 sm:grid-cols-2">
        {SLOTS.map((s) => (
          <label key={s.id} className="flex min-h-10 max-lg:min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" className="size-4 accent-primary" disabled={busy} checked={me.freeSlots.includes(s.id)} onChange={(e) => send({ type: "slots.save", slots: e.target.checked ? [...me.freeSlots, s.id] : me.freeSlots.filter((x) => x !== s.id) })} />
            <span className="first-letter:uppercase">{say(slotText(s.id))}</span>
          </label>
        ))}
      </CardContent>
    </Card>
  );
}

export default function JobsPage() {
  const { t, state, actor } = useApp();
  const me = state.contractors.find((c) => c.id === actor.id);
  if (!me) return null;
  const order = { offered: 0, accepted: 1, awaiting_tenant: 2, closed: 3, intake: 4, awaiting_approval: 4 } as const;
  const jobs = [...state.tickets].sort((a, b) => order[a.status] - order[b.status] || b.updatedAt.localeCompare(a.updatedAt));
  const rating = ratingOf(me);
  return (
    <div className="space-y-6">
      <PageHeader title={t("jobs.title")} subtitle={`${me.name} · ${t("jobs.subtitle")}`} />
      <div className="grid grid-cols-2 gap-4 max-md:gap-2">
        <StatCard title={t("jobs.record")} value={me.visits ? `${Math.round((me.firstTimeFixes / me.visits) * 100)}%` : "–"} sub={t("jobs.recordSub", { n: me.visits })} icon={Target} />
        <StatCard title={t("jobs.rating")} value={rating ? rating.toFixed(1) : "–"} sub={t("jobs.ratingSub", { n: me.ratingCount })} icon={Star} tone="yellow" />
      </div>
      {jobs.length === 0 && <Empty>{t("jobs.empty")}</Empty>}
      {jobs.map((j) => <JobCard key={`${j.id}-${j.status}-${j.reopened}`} job={j} me={me} />)}
      <MyBills />
      <Availability me={me} />
    </div>
  );
}
