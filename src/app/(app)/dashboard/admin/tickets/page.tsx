"use client";

import { Plus, Wrench } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useApp } from "@/client/app";
import { Empty, PageHeader, SearchInput, StatusBadge, Tag, UrgencyBadge, useMore } from "@/components/bits";
import { LogRepairDialog } from "@/components/log-repair";
import { RepairFigures } from "@/components/repair-figures";
import { TicketStats } from "@/components/ticket-stats";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { stalled } from "@/core/followup";
import { addressOf, needsTakeover, phaseOf, unanswered } from "@/core/text";
import type { Ticket } from "@/core/types";
import { adminTicketPath } from "@/lib/paths";

const URGENCY = { emergency: 0, urgent: 1, routine: 2 } as const;
const waits = (x: Ticket, now: string, zone?: string) => (x.status === "awaiting_approval" || needsTakeover(x) || unanswered(x) || stalled(x, now, zone) ? 0 : x.status === "closed" ? 2 : 1);
const TABS = ["all", "open", "urgent", "in_progress", "closed"] as const;

export default function AdminTicketsPage() {
  const { t, say, state, ago } = useApp();
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<(typeof TABS)[number]>("all");
  const [logging, setLogging] = useState(false);
  const all = state.tickets;
  const now = new Date().toISOString();
  const urgent = (x: Ticket) => x.status !== "closed" && x.urgency !== "routine";
  const inTab = (x: Ticket, p: (typeof TABS)[number]) => p === "all" || (p === "urgent" ? urgent(x) : phaseOf(x) === p);
  const row = (x: Ticket) => ({
    x,
    resident: state.residents.find((r) => r.id === x.residentId),
    home: state.homes.find((h) => h.id === x.homeId),
    contractor: state.contractors.find((c) => c.id === x.contractorId),
  });
  const list = all
    .filter((x) => inTab(x, tab))
    .map(row)
    .filter(({ x, resident, home, contractor }) => [x.id, say(x.title), say(x.description), resident?.name, home && addressOf(home), contractor?.name].join(" ").toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => waits(a.x, now, state.settings.timeZone) - waits(b.x, now, state.settings.timeZone) || URGENCY[a.x.urgency] - URGENCY[b.x.urgency] || b.x.updatedAt.localeCompare(a.x.updatedAt));
  const { shown, more } = useMore(list);
  const closed = all.filter((x) => x.status === "closed").length;

  return (
    <div className="space-y-6">
      <PageHeader title={t("admin.title")} subtitle={t("admin.subtitle")}><Button disabled={!state.homes.length} onClick={() => setLogging(true)}><Plus />{t("log.title")}</Button></PageHeader>
      <TicketStats
        tickets={all}
        subs={{
          total: t("admin.totalSub", { n: all.filter(urgent).length }),
          open: t("admin.openSub", { n: all.filter((x) => waits(x, now, state.settings.timeZone) === 0).length }),
          progress: t("admin.progressSub", { n: all.filter((x) => x.status === "accepted").length }),
          closed: t("admin.closedSub", { rate: all.length ? Math.round((closed / all.length) * 100) : 0 }),
        }}
      />
      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
      <Card>
        <CardHeader className="gap-4">
          <SearchInput value={query} onChange={setQuery} label={t("tickets.search")} />
            <TabsList>{TABS.map((p) => <TabsTrigger key={p} value={p}>{t(`phase.${p}`)} ({all.filter((x) => inTab(x, p)).length})</TabsTrigger>)}</TabsList>
        </CardHeader>
        <CardContent className="px-3 md:px-6">
          <TabsContent value={tab}>
          {list.length === 0 ? <Empty>{t(query ? "common.noResults" : "admin.empty")}</Empty> : (
            <Table className="stack">
              <TableHeader><TableRow><TableHead>{t("col.ticket")}</TableHead><TableHead className="hidden md:table-cell">{t("col.resident")}</TableHead><TableHead>{t("common.status")}</TableHead><TableHead>{t("col.urgency")}</TableHead><TableHead className="hidden lg:table-cell">{t("col.contractor")}</TableHead><TableHead className="hidden xl:table-cell">{t("col.created")}</TableHead></TableRow></TableHeader>
              <TableBody>
                {shown.map(({ x, resident, home, contractor }) => (
                  <TableRow key={x.id} className="relative">
                    <TableCell className="whitespace-normal">
                      <Link href={adminTicketPath(x.id)} className="font-medium after:absolute after:inset-0">{say(x.title)}</Link>
                      <div className="text-sm text-muted-foreground">{x.id}{home && ` · ${addressOf(home)}`}</div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">{resident?.name}</TableCell>
                    <TableCell><span className="flex flex-wrap gap-1.5"><StatusBadge ticket={x} />{needsTakeover(x) ? <Tag tone="red">{t("tag.takeOver")}</Tag> : unanswered(x) ? <Tag tone="yellow">{t("tag.unanswered")}</Tag> : stalled(x, now, state.settings.timeZone) && <Tag tone="yellow">{t("tag.stalled")}</Tag>}</span></TableCell>
                    <TableCell>{x.trade && <UrgencyBadge urgency={x.urgency} />}</TableCell>
                    <TableCell className="hidden text-sm lg:table-cell">{contractor ? <span className="flex items-center gap-2"><Wrench className="h-4 w-4 text-muted-foreground" />{contractor.name}</span> : <span className="text-muted-foreground">{x.trade ? t("admin.unassigned") : ""}</span>}</TableCell>
                    <TableCell className="hidden text-sm xl:table-cell">{ago(x.createdAt)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {more}
          </TabsContent>
        </CardContent>
      </Card>
      </Tabs>
      <RepairFigures />
      {logging && <LogRepairDialog onClose={() => setLogging(false)} />}
    </div>
  );
}
