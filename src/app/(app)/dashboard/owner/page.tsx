"use client";

import { FileText, HandCoins, House } from "lucide-react";
import Link from "next/link";
import { useApp } from "@/client/app";
import { Empty, PageHeader, StatCard, StatusBadge, Tag } from "@/components/bits";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { isLet } from "@/core/overview";
import { statementTotal } from "@/core/owners";
import { balanceOf, isOverdue, leaseStatus, rentAt } from "@/core/rent";
import { addressOf } from "@/core/text";
import { statementPath } from "@/lib/paths";

export default function OwnerPage() {
  const { t, say, state, money, month, date, today } = useApp();
  const received = state.invoices.flatMap((i) => i.payments ?? []).filter((p) => p.on.startsWith(today.slice(0, 7))).reduce((s, p) => s + p.cents, 0);
  const last = state.statements[0];
  const vacant = state.homes.filter((h) => !isLet(state, h.id, today)).length;
  return (
    <div className="space-y-6">
      <PageHeader title={t("myh.title")} subtitle={t("myh.subtitle", { org: state.settings.orgName })} />
      <div className="grid grid-cols-2 gap-4 max-md:gap-2 @3xl/main:grid-cols-3 @max-3xl/main:[&>*:nth-child(3)]:col-span-2">
        <StatCard title={t("myh.received")} value={money(received)} sub={month(today.slice(0, 7))} icon={HandCoins} tone="text-green-500" />
        <StatCard title={t("over.let")} value={t("over.homesOf", { let: state.homes.length - vacant, homes: state.homes.length })} sub={t("over.letSub", { n: vacant })} icon={House} tone="text-blue-500" />
        <StatCard title={t("myh.lastStatement")} value={last ? money(statementTotal(last)) : "–"} sub={last ? month(last.month) : t("stmt.empty")} icon={FileText} />
      </div>
      {state.homes.length === 0 && <Empty>{t("myh.none")}</Empty>}
      <div className="grid gap-4 @3xl/main:grid-cols-2">
        {state.homes.map((h) => {
          const lease = state.leases.find((l) => l.homeId === h.id && leaseStatus(l, today) === "active");
          const mine = new Set(state.leases.filter((l) => l.homeId === h.id).map((l) => l.id));
          const late = state.invoices.filter((i) => i.leaseId && mine.has(i.leaseId) && isOverdue(i, today)).reduce((s, i) => s + balanceOf(i), 0);
          const repairs = state.tickets.filter((x) => x.homeId === h.id).slice(0, 4);
          return (
            <Card key={h.id} className="gap-3">
              <CardHeader className="flex flex-row items-start justify-between gap-3">
                <div><CardTitle>{addressOf(h)}</CardTitle><p className="mt-1 text-sm text-muted-foreground">{lease ? state.residents.find((r) => r.id === lease.residentId)?.name : t("homes.vacant")}</p></div>
                {lease && (late > 0 ? <Tag tone="red">{t("myh.late", { amount: money(late) })}</Tag> : <Tag tone="green">{t("myh.paid")}</Tag>)}
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                {lease && <div className="flex justify-between"><span className="text-muted-foreground">{t("myh.rent")}</span><span className="tabular-nums">{money(rentAt(lease, today))}</span></div>}
                {lease?.end && <div className="flex justify-between"><span className="text-muted-foreground">{t("lease.end")}</span><span>{date(lease.end)}</span></div>}
                <div><p className="mb-1 text-muted-foreground">{t("myh.repairs")}</p>
                  {repairs.length === 0 ? <p>{t("myh.noRepairs")}</p> : <ul className="space-y-1.5">{repairs.map((x) => <li key={x.id} className="flex items-center justify-between gap-2"><span>{say(x.title)} <span className="text-muted-foreground">· {date(x.createdAt)}</span></span><StatusBadge ticket={x} /></li>)}</ul>}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
      <Card className="gap-3">
        <CardHeader><CardTitle>{t("stmt.title")}</CardTitle></CardHeader>
        <CardContent>
          {state.statements.length === 0 ? <p className="text-sm text-muted-foreground">{t("stmt.empty")}</p> : (
            <ul className="divide-y">{state.statements.map((s) => <li key={s.id} className="flex items-center justify-between gap-3 py-0.5 text-sm"><Link href={statementPath("owner", s.id)} className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4 first-letter:uppercase">{month(s.month)}</Link><span className="font-medium tabular-nums">{money(statementTotal(s))}</span></li>)}</ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
