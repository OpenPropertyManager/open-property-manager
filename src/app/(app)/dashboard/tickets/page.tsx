"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useApp } from "@/client/app";
import { Empty, PageHeader, SearchInput, StatusBadge, UrgencyBadge } from "@/components/bits";
import { TicketStats } from "@/components/ticket-stats";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { phaseOf } from "@/core/text";
import { chatPath, PATHS } from "@/lib/paths";

export default function TicketsPage() {
  const { t, say, state, ago } = useApp();
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState("all");
  const all = state.tickets;
  const list = all
    .filter((x) => tab === "all" || phaseOf(x) === tab)
    .filter((x) => `${x.id} ${say(x.title)} ${say(x.description)}`.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  return (
    <div className="space-y-6">
      <PageHeader title={t("tickets.title")} subtitle={t("tickets.subtitle")}>
        <Button asChild><Link href={PATHS.chat}><Plus />{t("tickets.new")}</Link></Button>
      </PageHeader>
      <TicketStats tickets={all} subs={{ total: t("tickets.totalSub"), open: t("tickets.openSub"), progress: t("tickets.progressSub"), closed: t("tickets.closedSub") }} />
      <Tabs value={tab} onValueChange={setTab}>
      <Card>
        <CardHeader className="gap-4">
          <SearchInput value={query} onChange={setQuery} label={t("tickets.search")} />
            <TabsList className="h-auto flex-wrap">
              {(["all", "open", "in_progress", "closed"] as const).map((p) => <TabsTrigger key={p} value={p}>{t(`phase.${p}`)} ({p === "all" ? all.length : all.filter((x) => phaseOf(x) === p).length})</TabsTrigger>)}
            </TabsList>
        </CardHeader>
        <CardContent className="px-3 md:px-6">
          <TabsContent value={tab}>
          {list.length === 0 ? <Empty>{t(all.length ? "common.noResults" : "tickets.empty")}</Empty> : (
            <Table className="stack">
              <TableHeader><TableRow><TableHead>{t("col.ticket")}</TableHead><TableHead>{t("common.status")}</TableHead><TableHead className="hidden sm:table-cell">{t("col.urgency")}</TableHead><TableHead className="hidden md:table-cell">{t("col.created")}</TableHead></TableRow></TableHeader>
              <TableBody>
                {list.map((x) => (
                  <TableRow key={x.id} className="relative">
                    <TableCell className="whitespace-normal">
                      <Link href={chatPath(x.id)} className="font-medium after:absolute after:inset-0">{say(x.title)}</Link>
                      <div className="line-clamp-1 text-sm text-muted-foreground">{x.id} · {say(x.description)}</div>
                    </TableCell>
                    <TableCell><StatusBadge ticket={x} /></TableCell>
                    <TableCell className="hidden sm:table-cell">{x.trade && <UrgencyBadge urgency={x.urgency} />}</TableCell>
                    <TableCell className="hidden text-sm md:table-cell">{ago(x.createdAt)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          </TabsContent>
        </CardContent>
      </Card>
      </Tabs>
    </div>
  );
}
