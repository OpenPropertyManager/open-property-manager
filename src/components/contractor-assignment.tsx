"use client";

import { Clock, Star, Wrench } from "lucide-react";
import { useState } from "react";
import { useApp } from "@/client/app";
import { CityMap } from "@/components/city-map";
import { ConfirmDialog } from "@/components/form-dialog";
import { JobForms } from "@/components/job-forms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { rankContractors, visitsOf, type Candidate, type Factor } from "@/core/dispatch";
import { ratingOf, slotText } from "@/core/text";
import type { Home, Ticket } from "@/core/types";
import { cn } from "@/lib/utils";

const COLOR: Record<Factor, string> = { travel: "bg-[#2159d9] dark:bg-[#48cae4]", nearby: "bg-[#2a9d8f]", availability: "bg-[#5b8ff9]", quality: "bg-[#e9a23b]", price: "bg-[#8a6bb1]" };

function CandidateCard({ c, used, max, badge, active, onSelect }: { c: Candidate; used: Factor[]; max: Record<Factor, number>; badge?: string; active: boolean; onSelect: () => void }) {
  const { t, say } = useApp();
  const rating = ratingOf(c.contractor);
  return (
    <label className={cn("block cursor-pointer rounded-lg border p-3 transition has-focus-visible:ring-2 has-focus-visible:ring-ring", active ? "border-primary bg-primary/10 shadow-sm" : "bg-card hover:border-primary hover:bg-accent")}>
      <span className="flex flex-wrap items-center gap-2">
        <input type="radio" name="contractor" checked={active} onChange={onSelect} className="size-4 accent-primary" />
        <span className="font-medium">{c.contractor.name}</span>
        {badge && <Badge>{badge}</Badge>}
        <span className="ml-auto text-sm font-semibold tabular-nums">{t("assign.match", { n: c.score })}</span>
      </span>
      <span aria-hidden className="my-2 flex h-2 overflow-hidden rounded-full bg-muted">
        {used.map((f) => <span key={f} className={COLOR[f]} style={{ width: `${c.parts[f]}%` }} />)}
      </span>
      <span className="sr-only">{used.map((f) => `${t(`factor.${f}`)} ${t("assign.of", { part: c.parts[f], max: max[f] })}`).join(", ")}</span>
      <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-1"><Star aria-hidden className="h-3 w-3" />{rating ? rating.toFixed(1) : t("con.noRating")}</span>
        {c.reasons.map((r, i) => <span key={i} className="flex items-center gap-1">{i === 0 && <Clock aria-hidden className="h-3 w-3" />}{say(r)}</span>)}
      </span>
    </label>
  );
}

export function ContractorAssignment({ ticket, home }: { ticket: Ticket; home: Home }) {
  const { t, say, state, send, busy } = useApp();
  const [chosen, setChosen] = useState<string>();
  const assigned = state.contractors.find((c) => c.id === ticket.contractorId);
  const open = ticket.status === "awaiting_approval" && ticket.acknowledged;
  const [cancelling, setCancelling] = useState(false);
  const { candidates, excluded, used, max } = rankContractors(ticket, home.at, state.contractors.map((c) => ({ ...c, planned: visitsOf(state, c) })), new Date().toISOString(), state.settings.timeZone);
  const located = used.includes("travel");
  const selected = candidates.some((c) => c.contractor.id === chosen) ? chosen : candidates[0]?.contractor.id;
  const pick = candidates.find((c) => c.contractor.id === selected);

  if (!open && !assigned) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Wrench className="h-5 w-5" />{t("assign.title")}</CardTitle>
        {open && <CardDescription>{t("assign.text")}</CardDescription>}
      </CardHeader>
      <CardContent className="space-y-4">
        {assigned && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-green-200 bg-green-50 p-4 dark:border-green-900 dark:bg-green-950">
            <div>
              <p className="font-medium">{assigned.name}</p>
              <p className="text-sm text-muted-foreground">{[t(`status.${ticket.status}`), say(slotText(ticket.slotId, ticket.visitOn))].filter(Boolean).join(" · ")}</p>
              {ticket.completionNote && <p className="mt-1 text-sm">“{say(ticket.completionNote)}”</p>}
            </div>
            {ticket.status === "accepted" && <Button variant="outline" size="sm" disabled={busy} onClick={() => setCancelling(true)}>{t("assign.cancelVisit")}</Button>}
            {ticket.status === "offered" && <Button variant="outline" size="sm" disabled={busy} onClick={() => send({ type: "ticket.withdraw", ticketId: ticket.id })}>{t("assign.withdraw")}</Button>}
          </div>
        )}
        {assigned && (ticket.status === "offered" || ticket.status === "accepted") && (
          <details className="rounded-lg border px-4 py-1">
            <summary className="flex min-h-10 cursor-pointer items-center font-medium max-lg:min-h-11">{t("office.job", { name: assigned.name })}</summary>
            <p className="pb-3 text-sm text-muted-foreground">{t("office.jobText")}</p>
            <div className="space-y-4 pb-4"><JobForms key={ticket.status} job={ticket} me={assigned} /></div>
          </details>
        )}
        {open && candidates.length === 0 && <p role="alert" className="rounded-lg border border-destructive p-4">{t("assign.none")}</p>}
        {open && candidates.length > 0 && (
          <div className="grid gap-4 @4xl/main:grid-cols-2">
            <div className="space-y-3">
              {located ? <CityMap home={home} candidates={candidates} selected={selected} /> : <p className="rounded-lg bg-accent p-3 text-sm text-accent-foreground">{t("assign.noMap")}</p>}
              <ul aria-hidden className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                {used.map((f) => <li key={f} className="flex items-center gap-1.5"><span className={cn("size-2.5 rounded-sm", COLOR[f])} />{t(`factor.${f}`)} ({max[f]})</li>)}
              </ul>
            </div>
            <div className="space-y-3">
              <fieldset className="space-y-2">
                <legend className="sr-only">{t("assign.title")}</legend>
                {candidates.map((c, i) => <CandidateCard key={c.contractor.id} c={c} used={used} max={max} badge={i > 0 ? undefined : t(candidates.length === 1 ? "assign.only" : "assign.best")} active={c.contractor.id === selected} onSelect={() => setChosen(c.contractor.id)} />)}
              </fieldset>
              {pick && <Button className="h-auto min-h-10 max-lg:h-auto max-lg:min-h-11 w-full whitespace-normal" disabled={busy} onClick={() => send({ type: "ticket.offer", ticketId: ticket.id, contractorId: pick.contractor.id })}>{t("assign.offer", { name: pick.contractor.name })}</Button>}
            </div>
          </div>
        )}
        {open && excluded.length > 0 && (
          <details className="text-sm">
            <summary className="cursor-pointer py-1 text-muted-foreground">{t("assign.excluded", { n: excluded.length })}</summary>
            <ul className="mt-1 space-y-1">{excluded.map((e) => <li key={e.contractor.id} className="flex flex-wrap items-center gap-x-3 gap-y-1"><span><span className="font-medium">{e.contractor.name}</span>: {say(e.reason)}</span>{typeof e.reason !== "string" && e.reason.k === "why.declined" && <Button size="sm" variant="outline" disabled={busy} aria-label={`${t("assign.again")}: ${e.contractor.name}`} onClick={() => send({ type: "ticket.offer", ticketId: ticket.id, contractorId: e.contractor.id })}>{t("assign.again")}</Button>}</li>)}</ul>
          </details>
        )}
      </CardContent>
      {cancelling && <ConfirmDialog title={t("assign.cancelVisit")} text={t("assign.cancelText", { name: assigned?.name ?? "" })} onClose={() => setCancelling(false)} onConfirm={() => send({ type: "ticket.withdraw", ticketId: ticket.id })} />}
    </Card>
  );
}
