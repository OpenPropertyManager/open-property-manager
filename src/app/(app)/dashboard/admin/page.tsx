"use client";

import { ChevronRight, Circle, CircleCheck, Clock, HandCoins, House, MailWarning, Wrench } from "lucide-react";
import Link from "next/link";
import { useApp } from "@/client/app";
import { PageHeader, StatCard, Tag } from "@/components/bits";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { overview } from "@/core/overview";
import type { Key } from "@/i18n/catalog";
import { PATHS } from "@/lib/paths";

export default function OverviewPage() {
  const { t, state, money, month, today, session } = useApp();
  const o = overview(state, today, new Date().toISOString());
  const admin = PATHS.admin;
  // Most urgent first. A line without anything waiting is left out.
  const waiting: [Key, number, string][] = [
    ["over.emergencies", o.emergencies, admin.tickets], ["over.approvals", o.approvals, admin.tickets], ["over.renterQuestions", o.questions, admin.tickets], ["over.unanswered", o.unanswered, admin.tickets], ["over.stalled", o.stalled, admin.tickets], ["over.questions", o.invoiceQuestions, admin.invoices], ["over.late", o.money.late, admin.invoices],
    ["over.requests", o.requests, admin.requests], ["over.bills", o.bills, admin.invoices], ["over.unpaidBills", o.unpaidBills, admin.invoices], ["over.tasks", o.tasks, admin.tasks], ["over.statements", o.statements, admin.owners], ["over.withoutLease", o.withoutLease, admin.leases], ["over.ending", o.ending, admin.leases], ["over.inspections", o.inspections, admin.inspections], ["over.certificates", o.certificates, admin.contractors], ["over.expiring", o.expiring, admin.documents], ["over.refunds", o.refunds, admin.invoices],
  ];
  const list = waiting.filter(([, n]) => n > 0);
  const share = o.money.charged ? Math.round((o.money.received / o.money.charged) * 100) : 0;
  // A new organisation: gone once each has been done.
  const steps: [Key, boolean, string][] = [["first.address", state.settings.address !== "-", admin.settings], ["first.homes", state.homes.length > 0, admin.residents], ["first.contractors", state.contractors.length > 0, admin.contractors]];
  return (
    <div className="flex flex-col gap-6 max-md:gap-4">
      <div className="max-md:-order-2"><PageHeader title={t("over.title")} subtitle={t("over.subtitle")} /></div>
      {session?.mode === "live" && session.stuck > 0 && <p role="alert" className="flex items-start gap-3 rounded-xl border-2 border-destructive p-4 max-md:-order-1"><MailWarning className="mt-0.5 size-5 shrink-0 text-destructive" />{t("mail.stuck", { n: session.stuck })}</p>}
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
      <div className="grid grid-cols-2 gap-4 max-md:gap-2 @4xl/main:grid-cols-4">
        <StatCard title={t("ainv.received")} value={money(o.money.received)} sub={t("ainv.receivedSub", { amount: money(o.money.charged), month: month(today.slice(0, 7)) })} icon={HandCoins} tone="text-green-500" />
        <StatCard title={t("ainv.overdue")} value={money(o.money.overdue)} sub={t("ainv.overdueSub", { n: o.money.late })} icon={Clock} tone="text-red-500" />
        <StatCard title={t("over.let")} value={t("over.homesOf", { let: o.let, homes: o.homes })} sub={t("over.letSub", { n: o.homes - o.let })} icon={House} tone="text-blue-500" />
        <StatCard title={t("over.repairs")} value={o.openRepairs} sub={t("over.repairsSub", { n: o.emergencies + o.approvals })} icon={Wrench} tone="text-yellow-500" />
      </div>
      <Card className="gap-3 py-5">
        <CardHeader><CardTitle>{t("over.money")}</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          <div className="h-2.5 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${share}%`}><div className="h-full rounded-full bg-success" style={{ width: `${share}%` }} /></div>
          <p className="text-sm text-muted-foreground">{t("over.moneyText", { received: money(o.money.received), charged: money(o.money.charged) })}</p>
        </CardContent>
      </Card>
      {/* On a phone the work comes before the numbers. */}
      <Card className="gap-3 py-5 max-md:-order-1">
        <CardHeader><CardTitle>{t("over.attention")}</CardTitle></CardHeader>
        <CardContent className="px-3 md:px-6">
          {list.length === 0 ? <p className="flex items-center gap-2 text-muted-foreground"><CircleCheck className="size-5 text-success" />{t("over.nothing")}</p> : (
            <ul className="divide-y">
              {list.map(([key, n, href]) => (
                <li key={key}><Link href={href} className="flex min-h-12 items-center gap-3 rounded-md px-2 py-2 hover:bg-accent"><Tag tone={key === "over.emergencies" || key === "over.late" ? "red" : "blue"}>{n}</Tag><span className="flex-1">{t(key)}</span><ChevronRight aria-hidden className="size-4 text-muted-foreground" /></Link></li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
