"use client";

import { CalendarClock, FileText, KeyRound, Pencil, Plus, TrendingUp, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/client/app";
import { fromCents, toCents } from "@/client/money";
import { Check, Empty, Field, PageHeader, StatCard, Tag, useMore } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RaiseDialog } from "@/components/rent-dialogs";
import { leaseStatus, rentAt, rentersOf } from "@/core/rent";
import { addDays } from "@/core/time";
import { addressOf } from "@/core/text";
import type { Lease } from "@/core/types";

const AMOUNT = "[0-9.,]+";

function LeaseDialog({ lease, residentId: first, onClose }: { lease?: Lease; residentId?: string; onClose: () => void }) {
  const { t, state, send, busy, today } = useApp();
  const residents = state.residents.filter((r) => r.status !== "moved_out");
  const [residentId, setResidentId] = useState(lease?.residentId ?? first ?? residents[0]?.id ?? "");
  const resident = state.residents.find((r) => r.id === residentId);
  const home = state.homes.find((h) => h.id === (lease?.homeId ?? resident?.homeId));
  const [others, setOthers] = useState(lease?.coIds ?? []);
  const mates = residents.filter((r) => r.id !== residentId && r.homeId === home?.id);
  const money = (id: string, label: string, cents?: number, required = false) => (
    <Field id={id} label={`${label} (€)`}><Input id={id} name={id} inputMode="decimal" pattern={AMOUNT} required={required} defaultValue={cents ? fromCents(cents) : ""} /></Field>
  );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const v = (k: string) => String(f.get(k) ?? "");
            const saved = await send({ type: "lease.save", lease: { id: lease?.id, residentId, coIds: others.filter((id) => mates.some((m) => m.id === id)), start: v("start"), end: v("end"), rentCents: toCents(v("rent")), serviceCents: toCents(v("service")), depositCents: toCents(v("deposit")), dueDay: Number(v("dueDay")) } });
            if (saved) { toast.success(t("common.saved")); onClose(); }
          }}
        >
          <DialogHeader><DialogTitle>{lease ? t("lease.edit") : t("lease.new")}</DialogTitle><DialogDescription>{home ? `${addressOf(home)}, ${home.city}` : t("lease.newText")}</DialogDescription></DialogHeader>
          {lease ? <p className="font-medium">{resident?.name}</p> : (
            <Field id="resident" label={t("ainv.resident")}>
              <Select value={residentId} onValueChange={setResidentId}><SelectTrigger id="resident" className="w-full"><SelectValue /></SelectTrigger><SelectContent>{residents.map((r) => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}</SelectContent></Select>
            </Field>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="start" label={t("lease.start")}><Input key={residentId} id="start" name="start" type="date" required defaultValue={lease?.start ?? resident?.leaseStart} /></Field>
            <Field id="end" label={`${t("lease.end")} (${t("common.optional")})`}><Input id="end" name="end" type="date" defaultValue={lease?.end} /></Field>
            {money("rent", t("lease.rent"), lease && rentAt(lease, today), true)}
            {money("service", t("ainv.serviceLine"), lease?.serviceCents)}
            {money("deposit", t("lease.deposit"), lease?.depositCents)}
            <Field id="dueDay" label={t("lease.dueDay")}><Input id="dueDay" name="dueDay" type="number" min={1} max={28} required defaultValue={lease?.dueDay ?? 1} /></Field>
          </div>
          <fieldset className="space-y-1">
            <legend className="text-sm font-medium">{t("lease.others")}</legend>
            {mates.map((m) => <Check key={m.id} checked={others.includes(m.id)} onChange={(on) => setOthers(on ? [...others, m.id] : others.filter((x) => x !== m.id))}>{m.name}</Check>)}
            <p className="text-xs text-muted-foreground">{t(mates.length ? "lease.othersHelp" : "lease.noOthers")}</p>
          </fieldset>
          {lease && <p className="text-sm text-muted-foreground">{t("lease.editNote")}</p>}
          <DialogFooter>{lease && !state.invoices.some((i) => i.leaseId === lease.id) && <Button type="button" variant="ghost" className="mr-auto text-destructive" disabled={busy} onClick={async () => { if (await send({ type: "lease.remove", leaseId: lease.id })) onClose(); }}>{t("common.remove")}</Button>}<Button type="button" variant="outline" onClick={onClose}>{t("common.cancel")}</Button><Button type="submit" disabled={busy || !residentId}>{t("common.save")}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function LeasesPage() {
  const { t, state, send, busy, money, date, today } = useApp();
  const [raising, setRaising] = useState(false);
  const [open, setOpen] = useState<{ lease?: Lease; residentId?: string }>();
  const soon = addDays(today, 90);
  const order = { active: 0, upcoming: 1, ended: 2 };
  const leases = state.leases.map((l) => ({ ...l, status: leaseStatus(l, today) })).sort((a, b) => order[a.status] - order[b.status] || (a.end || "9").localeCompare(b.end || "9"));
  const { shown, more } = useMore(leases);
  const active = leases.filter((l) => l.status === "active");
  const ending = active.filter((l) => l.end && l.end <= soon);
  const without = state.residents.filter((r) => r.status !== "moved_out" && !leases.some((l) => rentersOf(l).includes(r.id) && l.status !== "ended"));

  return (
    <div className="space-y-6">
      <PageHeader title={t("lease.title")} subtitle={t("lease.subtitle")}><Button variant="outline" onClick={() => setRaising(true)}><TrendingUp />{t("raise.open")}</Button><Button onClick={() => setOpen({})}><Plus />{t("lease.new")}</Button></PageHeader>
      <div className="grid grid-cols-2 gap-4 max-md:gap-2 @3xl/main:grid-cols-3 @max-3xl/main:[&>*:nth-child(3)]:col-span-2">
        <StatCard title={t("lease.monthly")} value={money(active.reduce((s, l) => s + rentAt(l, today) + l.serviceCents, 0))} sub={t("lease.monthlySub", { n: active.length })} icon={KeyRound} />
        <StatCard title={t("lease.ending")} value={ending.length} sub={t("lease.endingSub")} icon={CalendarClock} tone="text-yellow-500" />
        <StatCard title={t("lease.missing")} value={without.length} sub={t("lease.missingSub")} icon={FileText} tone="text-blue-500" />
      </div>
      {without.length > 0 && (
        <Card className="gap-3 py-5"><CardContent>
          <h2 className="mb-2 font-medium">{t("lease.missing")}</h2>
          <ul className="flex flex-wrap gap-2">{without.map((r) => <li key={r.id}><Button size="sm" variant="outline" onClick={() => setOpen({ residentId: r.id })}><Plus />{r.name}</Button></li>)}</ul>
        </CardContent></Card>
      )}
      <Card><CardContent className="px-3 md:px-6">
        {leases.length === 0 ? <Empty>{t("lease.empty")}</Empty> : (
          <Table className="stack">
            <TableHeader><TableRow><TableHead>{t("ainv.resident")}</TableHead><TableHead className="hidden md:table-cell">{t("lease.period")}</TableHead><TableHead>{t("lease.perMonth")}</TableHead><TableHead className="hidden lg:table-cell">{t("lease.deposit")}</TableHead><TableHead>{t("common.status")}</TableHead><TableHead className="text-right">{t("common.actions")}</TableHead></TableRow></TableHeader>
            <TableBody>
              {shown.map((l) => {
                const r = state.residents.find((x) => x.id === l.residentId);
                const names = rentersOf(l).map((id) => state.residents.find((x) => x.id === id)?.name).join(", ");
                const h = state.homes.find((x) => x.id === l.homeId);
                const next = l.increases?.find((i) => i.from > today);
                return (
                  <TableRow key={l.id}>
                    <TableCell className="whitespace-normal"><p className="font-medium">{names}</p><p className="text-sm text-muted-foreground">{h && addressOf(h)}</p></TableCell>
                    <TableCell className="hidden md:table-cell">{date(l.start)} – {l.end ? date(l.end) : t("lease.open")}</TableCell>
                    <TableCell className="tabular-nums">{money(rentAt(l, today) + l.serviceCents)}{next && <span className="flex items-center gap-1 text-sm whitespace-normal text-muted-foreground">{t("raise.next", { rent: money(next.rentCents + l.serviceCents), date: date(next.from) })}{l.increases!.at(-1) === next && <Button size="icon" variant="ghost" className="size-7" disabled={busy} aria-label={`${t("raise.cancel")}: ${r?.name}`} onClick={async () => { if (await send({ type: "rent.increase.cancel", leaseId: l.id, from: next.from })) toast.success(t("raise.cancelled")); }}><X /></Button>}</span>}</TableCell>
                    <TableCell className="hidden tabular-nums lg:table-cell">{money(l.depositCents)}</TableCell>
                    <TableCell><Tag tone={l.status === "ended" ? "gray" : l.status === "upcoming" ? "blue" : l.end && l.end <= soon ? "yellow" : "green"}>{t(l.status === "active" && l.end && l.end <= soon ? "leaseStatus.ending" : `leaseStatus.${l.status}`)}</Tag></TableCell>
                    <TableCell className="sm:text-right"><Button size="sm" variant="outline" aria-label={`${t("common.edit")}: ${r?.name}`} onClick={() => setOpen({ lease: state.leases.find((x) => x.id === l.id) })}><Pencil /><span className="hidden sm:inline">{t("common.edit")}</span></Button></TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
        {more}
      </CardContent></Card>
      {raising && <RaiseDialog onClose={() => setRaising(false)} />}
      {open && <LeaseDialog {...open} onClose={() => setOpen(undefined)} />}
    </div>
  );
}
