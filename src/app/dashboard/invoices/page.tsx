"use client";

import { MessageSquare } from "lucide-react";
import { useApp } from "@/client/app";
import { useStartChat } from "@/client/use-start-chat";
import { Empty, PageHeader } from "@/components/bits";
import { InvoiceBadge } from "@/components/invoice-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { balanceOf, paidCents } from "@/core/rent";
import { invoiceTotal } from "@/core/text";

export default function InvoicesPage() {
  const { t, say, state, money, date, month, busy } = useApp();
  const { start } = useStartChat();
  const list = [...state.invoices].sort((a, b) => b.month.localeCompare(a.month));
  return (
    <div className="space-y-6">
      <PageHeader title={t("inv.title")} subtitle={t("inv.subtitle")} />
      {list.length === 0 && <Empty>{t("inv.empty")}</Empty>}
      <div className="grid gap-4 @3xl/main:grid-cols-2">
        {list.map((i) => (
          <Card key={i.id} className="gap-4">
            <CardHeader className="flex flex-row items-start justify-between">
              <div>
                <CardTitle className="first-letter:uppercase">{month(i.month)}</CardTitle>
                <p className="mt-1 text-sm text-muted-foreground">{i.id} · {t("inv.due")} {date(i.due)}</p>
              </div>
              <InvoiceBadge invoice={i} />
            </CardHeader>
            <CardContent className="space-y-4">
              <dl className="space-y-1.5 text-sm">
                {i.lines.map((l, n) => <div key={n} className="flex justify-between gap-4"><dt className="text-muted-foreground">{say(l.label)}</dt><dd className="tabular-nums">{money(l.cents)}</dd></div>)}
                <div className="flex justify-between gap-4 border-t pt-2 text-base font-semibold"><dt>{t("inv.total")}</dt><dd className="tabular-nums">{money(invoiceTotal(i))}</dd></div>
                {i.status !== "paid" && paidCents(i) > 0 && <div className="flex justify-between gap-4"><dt className="text-muted-foreground">{t("pay.received")}</dt><dd className="tabular-nums">{money(paidCents(i))}</dd></div>}
                {i.status !== "paid" && paidCents(i) > 0 && <div className="flex justify-between gap-4 font-semibold"><dt>{t("pay.toPay")}</dt><dd className="tabular-nums">{money(balanceOf(i))}</dd></div>}
              </dl>
              {i.dispute?.answer && <p className="rounded-lg bg-accent p-3 text-sm text-accent-foreground">{t("inv.answer", { answer: i.dispute.answer })}</p>}
              {i.status === "open" && i.remindedAt.length > 0 && <p className="text-sm text-muted-foreground">{t("inv.reminded", { date: date(i.remindedAt.at(-1)!) })}</p>}
              <Button variant="outline" disabled={busy} onClick={() => void start({ text: t("inv.askText", { id: i.id }) }, i.id)}><MessageSquare />{t("inv.ask")}</Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
