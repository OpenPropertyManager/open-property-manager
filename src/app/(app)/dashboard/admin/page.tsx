"use client";

import { BotOff, ChevronRight, Circle, CircleCheck, Clock, HandCoins, House, MailWarning, Wrench } from "lucide-react";
import Link from "next/link";
import { useApp } from "@/client/app";
import { attention } from "@/client/attention";
import { PageHeader, StatCard, StatusBadge, Tag, UrgencyBadge } from "@/components/bits";
import { RentChart, Ring } from "@/components/charts";
import { QuickActions } from "@/components/create";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { modelTrouble, overview, rentByMonth } from "@/core/overview";
import { addressOf, phaseOf } from "@/core/text";
import { DEFAULT_ZONE } from "@/core/time";
import type { Key } from "@/i18n/catalog";
import { adminTicketPath, PATHS } from "@/lib/paths";

export default function OverviewPage() {
  const { t, say, ago, state, actor, money, month, today, session } = useApp();
  const o = overview(state, today, new Date().toISOString());
  const trouble = session?.model ? modelTrouble(state, new Date().toISOString()) : null;
  const admin = PATHS.admin;
  const list = attention(state, actor, today);
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: state.settings.timeZone ?? DEFAULT_ZONE }).format(new Date()));
  const phases = (["open", "in_progress", "closed"] as const).map((p) => ({ name: t(`phase.${p}`), n: state.tickets.filter((x) => x.trade && phaseOf(x) === p).length, color: `var(--phase-${p === "in_progress" ? "progress" : p})` }));
  const recent = state.tickets.filter((x) => x.trade).toSorted((x, y) => y.createdAt.localeCompare(x.createdAt)).slice(0, 5);
  // A new organisation: gone once each has been done.
  const steps: [Key, boolean, string][] = [["first.address", state.settings.address !== "-", admin.settings], ["first.homes", state.homes.length > 0, admin.residents], ["first.contractors", state.contractors.length > 0, admin.contractors]];
  return (
    <div className="flex flex-col gap-6 max-md:gap-4">
      <div className="max-md:-order-2"><PageHeader title={t(hour < 12 ? "hi.morning" : hour < 18 ? "hi.afternoon" : "hi.evening", { name: state.settings.orgName })} subtitle={t("over.subtitle")} /></div>
      {session?.mode === "live" && session.stuck > 0 && <p role="alert" className="flex items-start gap-3 rounded-xl border-2 border-destructive p-4 max-md:-order-1"><MailWarning className="mt-0.5 size-5 shrink-0 text-destructive" />{t("mail.stuck", { n: session.stuck })}</p>}
      {trouble && <p role="status" className="flex items-start gap-3 rounded-xl border-2 border-yellow-500 p-4 max-md:-order-1"><BotOff aria-hidden className="mt-0.5 size-5 shrink-0" />{t(`model.${trouble}`)}</p>}
      {steps.some(([, done]) => !done) && (
        <Card className="gap-3 py-5 max-md:-order-1">
          <CardHeader><CardTitle>{t("first.title")}</CardTitle></CardHeader>
          <CardContent className="px-3 md:px-6">
            <ol className="divide-y">
              {steps.map(([key, done, href]) => (
                <li key={key}><Link href={href} className="flex min-h-12 items-center gap-3 rounded-md px-2 py-2 hover:bg-accent">{done ? <CircleCheck aria-hidden className="size-5 shrink-0 text-success" /> : <Circle aria-hidden className="size-5 shrink-0 text-muted-foreground" />}<span className="flex-1">{t(key)}{done && <span className="sr-only">: {t("first.done")}</span>}</span><ChevronRight aria-hidden className="size-4 text-muted-foreground" /></Link></li>
              ))}
            </ol>
          </CardContent>
        </Card>
      )}
      <QuickActions />
      <div className="grid grid-cols-2 gap-4 max-md:gap-2 @4xl/main:grid-cols-4">
        <StatCard title={t("ainv.received")} value={money(o.money.received)} sub={t("ainv.receivedSub", { amount: money(o.money.charged), month: month(today.slice(0, 7)) })} icon={HandCoins} tone="green" />
        <StatCard title={t("ainv.overdue")} value={money(o.money.overdue)} sub={t("ainv.overdueSub", { n: o.money.late })} icon={Clock} tone="red" />
        <StatCard title={t("over.let")} value={t("over.homesOf", { let: o.let, homes: o.homes })} sub={t("over.letSub", { n: o.homes - o.let })} icon={House} />
        <StatCard title={t("over.repairs")} value={o.openRepairs} sub={t("over.repairsSub", { n: o.emergencies + o.approvals })} icon={Wrench} tone="yellow" />
      </div>
      <div className="grid gap-6 max-md:gap-4 @4xl/main:grid-cols-3">
        <Card className="@4xl/main:col-span-2">
          <CardHeader><CardTitle>{t("chart.rent")}</CardTitle><CardDescription>{t("chart.rentText")}</CardDescription></CardHeader>
          <CardContent><RentChart data={rentByMonth(state, today)} /></CardContent>
        </Card>
        {/* On a phone the work comes before the numbers. */}
        <Card className="gap-3 max-md:-order-1">
          <CardHeader><CardTitle>{t("over.attention")}</CardTitle></CardHeader>
          <CardContent className="max-h-80 overflow-y-auto px-3 max-md:max-h-none">
            {list.length === 0 ? <p className="flex items-center gap-2 px-2 text-muted-foreground"><CircleCheck className="size-5 text-success" />{t("over.nothing")}</p> : (
              <ul className="divide-y">
                {list.map(({ key, n, href, urgent }) => (
                  <li key={key}><Link href={href} className="flex min-h-12 items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-accent"><Tag tone={urgent ? "red" : "blue"}>{n}</Tag><span className="flex-1">{t(key)}</span><ChevronRight aria-hidden className="size-4 text-muted-foreground" /></Link></li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
      {recent.length > 0 && <div className="grid items-start gap-6 max-md:gap-4 @4xl/main:grid-cols-3">
        <Card className="gap-3 @4xl/main:col-span-2">
          <CardHeader className="flex items-center justify-between"><CardTitle>{t("over.recent")}</CardTitle><Button asChild variant="link" size="sm" className="px-0"><Link href={admin.tickets}>{t("over.all")}</Link></Button></CardHeader>
          <CardContent className="px-3 md:px-5">
            <Table className="stack">
              <TableHeader><TableRow><TableHead>{t("col.ticket")}</TableHead><TableHead>{t("common.status")}</TableHead><TableHead>{t("col.urgency")}</TableHead><TableHead className="hidden xl:table-cell">{t("col.created")}</TableHead></TableRow></TableHeader>
              <TableBody>
                {recent.map((x) => {
                  const home = state.homes.find((h) => h.id === x.homeId);
                  return (
                    <TableRow key={x.id} className="relative">
                      <TableCell className="whitespace-normal"><Link href={adminTicketPath(x.id)} className="font-medium after:absolute after:inset-0">{say(x.title)}</Link><div className="text-sm text-muted-foreground"><span className="font-medium text-primary">{x.id}</span>{home && ` · ${addressOf(home)}`}</div></TableCell>
                      <TableCell><StatusBadge ticket={x} /></TableCell>
                      <TableCell><UrgencyBadge urgency={x.urgency} /></TableCell>
                      <TableCell className="hidden text-sm xl:table-cell">{ago(x.createdAt)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>{t("chart.repairs")}</CardTitle></CardHeader>
          <CardContent><Ring parts={phases} label={t("chart.total")} /></CardContent>
        </Card>
      </div>}
    </div>
  );
}
