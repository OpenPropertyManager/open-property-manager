"use client";

import { CalendarClock, FileText, KeyRound, Pencil, Plus, TrendingUp, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/client/app";
import { Empty, PageHeader, SearchInput, StatCard, Tag, useMore } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { LeaseDialog } from "@/components/lease-dialog";
import { RaiseDialog } from "@/components/rent-dialogs";
import { leaseStatus, rentAt, rentersOf } from "@/core/rent";
import { addDays } from "@/core/time";
import { addressOf } from "@/core/text";
import type { Lease } from "@/core/types";
import { adminResidentPath } from "@/lib/paths";

export default function LeasesPage() {
  const { t, state, send, busy, money, date, today } = useApp();
  const [raising, setRaising] = useState(false);
  const [open, setOpen] = useState<{ lease?: Lease; residentId?: string }>();
  const soon = addDays(today, 90);
  const order = { active: 0, upcoming: 1, ended: 2 };
  const leases = state.leases.map((l) => ({ ...l, status: leaseStatus(l, today) })).sort((a, b) => order[a.status] - order[b.status] || (a.end || "9").localeCompare(b.end || "9"));
  const [query, setQuery] = useState("");
  const namesOf = (l: Lease) => rentersOf(l).map((id) => state.residents.find((x) => x.id === id)?.name).join(", ");
  const words = query.trim().toLowerCase();
  const found = !words ? leases : leases.filter((l) => { const h = state.homes.find((x) => x.id === l.homeId); return `${namesOf(l)} ${h ? addressOf(h) : ""}`.toLowerCase().includes(words); });
  const { shown, more } = useMore(found);
  const active = leases.filter((l) => l.status === "active");
  const ending = active.filter((l) => l.end && l.end <= soon);
  const without = state.residents.filter((r) => r.status !== "moved_out" && !leases.some((l) => rentersOf(l).includes(r.id) && l.status !== "ended"));

  return (
    <div className="space-y-6">
      <PageHeader title={t("lease.title")} subtitle={t("lease.subtitle")}><Button variant="outline" onClick={() => setRaising(true)}><TrendingUp />{t("raise.open")}</Button><Button onClick={() => setOpen({})}><Plus />{t("lease.new")}</Button></PageHeader>
      <div className="grid grid-cols-2 gap-4 max-md:gap-2 @3xl/main:grid-cols-3 @max-3xl/main:[&>*:nth-child(3)]:col-span-2">
        <StatCard title={t("lease.monthly")} value={money(active.reduce((s, l) => s + rentAt(l, today) + l.serviceCents, 0))} sub={t("lease.monthlySub", { n: active.length })} icon={KeyRound} />
        <StatCard title={t("lease.ending")} value={ending.length} sub={t("lease.endingSub")} icon={CalendarClock} tone="yellow" />
        <StatCard title={t("lease.missing")} value={without.length} sub={t("lease.missingSub")} icon={FileText} tone="blue" />
      </div>
      {without.length > 0 && (
        <Card className="gap-3 py-5"><CardContent>
          <h2 className="mb-2 font-medium">{t("lease.missing")}</h2>
          <ul className="flex flex-wrap gap-2">{without.map((r) => <li key={r.id} className="min-w-0"><Button size="sm" variant="outline" className="h-auto min-h-9 max-w-full whitespace-normal" onClick={() => setOpen({ residentId: r.id })}><Plus /><span className="min-w-0">{r.name}</span></Button></li>)}</ul>
        </CardContent></Card>
      )}
      <Card>{leases.length > 0 && <CardHeader><SearchInput value={query} onChange={setQuery} label={t("lease.search")} /></CardHeader>}<CardContent className="px-3 md:px-6">
        {found.length === 0 ? <Empty>{t(leases.length ? "common.noResults" : "lease.empty")}</Empty> : (
          <Table className="stack">
            <TableHeader><TableRow><TableHead>{t("ainv.resident")}</TableHead><TableHead className="hidden md:table-cell">{t("lease.period")}</TableHead><TableHead>{t("lease.perMonth")}</TableHead><TableHead className="hidden lg:table-cell">{t("lease.deposit")}</TableHead><TableHead>{t("common.status")}</TableHead><TableHead className="text-right">{t("common.actions")}</TableHead></TableRow></TableHeader>
            <TableBody>
              {shown.map((l) => {
                const r = state.residents.find((x) => x.id === l.residentId);
                const h = state.homes.find((x) => x.id === l.homeId);
                const next = l.increases?.find((i) => i.from > today);
                return (
                  <TableRow key={l.id}>
                    <TableCell className="whitespace-normal"><Link href={adminResidentPath(l.residentId)} className="tap font-medium underline-offset-4 hover:underline">{namesOf(l)}</Link><p className="text-sm text-muted-foreground">{h && addressOf(h)}</p></TableCell>
                    <TableCell className="hidden md:table-cell">{date(l.start)} – {l.end ? date(l.end) : t("lease.open")}</TableCell>
                    <TableCell className="tabular-nums">{money(rentAt(l, today) + l.serviceCents)}{next && <span className="flex items-center gap-1 text-sm whitespace-normal text-muted-foreground">{t("raise.next", { rent: money(next.rentCents + l.serviceCents), date: date(next.from) })}{l.increases!.at(-1) === next && <Button size="icon" variant="ghost" className="size-7" disabled={busy} aria-label={`${t("raise.cancel")}: ${r?.name}`} onClick={async () => { if (await send({ type: "rent.increase.cancel", leaseId: l.id, from: next.from })) toast.success(t("raise.cancelled")); }}><X /></Button>}</span>}</TableCell>
                    <TableCell className="hidden tabular-nums lg:table-cell">{money(l.depositCents)}</TableCell>
                    <TableCell><Tag tone={l.status === "ended" ? "gray" : l.status === "upcoming" ? "blue" : l.end && l.end <= soon ? "yellow" : "green"}>{t(l.status === "active" && l.end && l.end <= soon ? "leaseStatus.ending" : `leaseStatus.${l.status}`)}</Tag></TableCell>
                    <TableCell className="max-sm:ml-auto sm:text-right"><Button size="sm" variant="outline" aria-label={`${t("common.edit")}: ${r?.name}`} onClick={() => setOpen({ lease: state.leases.find((x) => x.id === l.id) })}><Pencil /><span className="hidden sm:inline">{t("common.edit")}</span></Button></TableCell>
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
