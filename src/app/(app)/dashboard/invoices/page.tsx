"use client";

import { MessageSquare, Printer } from "lucide-react";
import Link from "next/link";
import { useApp } from "@/client/app";
import { useStartChat } from "@/client/use-start-chat";
import { Empty, PageHeader } from "@/components/bits";
import { HowToPay } from "@/components/invoice-print";
import { PayButton } from "@/components/pay-button";
import { InvoiceBadge } from "@/components/invoice-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { balanceOf, leaseStatus, paidCents, rentAt } from "@/core/rent";
import { invoiceTotal } from "@/core/text";
import { invoicePath } from "@/lib/paths";

export default function InvoicesPage() {
  const { t, say, state, money, date, month, busy, today } = useApp();
  const { start } = useStartChat();
  const list = [...state.invoices].sort((a, b) => b.month.localeCompare(a.month));
  const lease = state.leases.find((l) => leaseStatus(l, today) !== "ended");
  const next = lease?.increases?.find((i) => i.from > today);
  return (
    <div className="space-y-6">
      <PageHeader title={t("inv.title")} subtitle={t("inv.subtitle")} />
      {next && <p className="rounded-lg bg-accent p-3 text-sm text-accent-foreground">{t("raise.forYou", { date: date(next.from), rent: money(next.rentCents), old: money(rentAt(lease!, today)) })}</p>}
      {list.length === 0 && <Empty>{t("inv.empty")}</Empty>}
      <div className="grid gap-4 @3xl/main:grid-cols-2">
        {list.map((i) => {
          const owed = i.status === "open" || i.status === "disputed";
          return (
          <Card key={i.id} className="gap-4">
            <CardHeader className="flex flex-row items-start justify-between">
              <div>
                <CardTitle className="first-letter:uppercase">{i.kind ? t("svc.title") : month(i.month)}</CardTitle>
                <p className="mt-1 text-sm text-muted-foreground">{i.id} · {t("inv.due")} {date(i.due)}</p>
              </div>
              <InvoiceBadge invoice={i} />
            </CardHeader>
            <CardContent className="space-y-4">
              <dl className="space-y-1.5 text-sm">
                {i.lines.map((l, n) => <div key={n} className="flex justify-between gap-4"><dt className="text-muted-foreground">{say(l.label)}</dt><dd className="tabular-nums">{money(l.cents)}</dd></div>)}
                <div className="flex justify-between gap-4 border-t pt-2 text-base font-semibold"><dt>{t("inv.total")}</dt><dd className="tabular-nums">{money(invoiceTotal(i))}</dd></div>
                {owed && paidCents(i) > 0 && <div className="flex justify-between gap-4"><dt className="text-muted-foreground">{t("pay.received")}</dt><dd className="tabular-nums">{money(paidCents(i))}</dd></div>}
                {owed && paidCents(i) > 0 && <div className="flex justify-between gap-4 font-semibold"><dt>{t("pay.toPay")}</dt><dd className="tabular-nums">{money(balanceOf(i))}</dd></div>}
              </dl>
              {i.dispute?.answer && <p className="rounded-lg bg-accent p-3 text-sm text-accent-foreground">{t("inv.answer", { answer: i.dispute.answer })}</p>}
              {i.status === "open" && i.remindedAt.length > 0 && <p className="text-sm text-muted-foreground">{t("inv.reminded", { date: date(i.remindedAt.at(-1)!) })}</p>}
              {balanceOf(i) < 0 && <p className="text-sm text-muted-foreground">{t("pay.overRenter", { amount: money(-balanceOf(i)) })}</p>}
              {i.cancelled && <p className="rounded-lg bg-accent p-3 text-sm text-accent-foreground">{t("inv.cancelled", { reason: i.cancelled.reason })}</p>}
              {i.status === "open" && <HowToPay invoice={i} />}
              <div className="flex flex-wrap gap-2">
              <PayButton invoice={i} />
              <Button asChild variant="outline"><Link href={invoicePath(i.id)}><Printer />{t("inv.view")}</Link></Button>
              <Button variant="outline" disabled={busy} onClick={() => void start({ text: t("inv.askText", { id: i.id }) }, i.id)}><MessageSquare />{t("inv.ask")}</Button>
              </div>
            </CardContent>
          </Card>
          );
        })}
      </div>
    </div>
  );
}
