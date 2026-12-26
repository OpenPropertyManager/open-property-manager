"use client";

import { CreditCard, FlaskConical } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useApp } from "@/client/app";
import { Empty } from "@/components/bits";
import { RecordPage } from "@/components/record-page";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { balanceOf } from "@/core/rent";
import { invoicePath, PATHS } from "@/lib/paths";

/** Demo only: stands in for the page of the payment provider. */
function Practice({ id }: { id: string }) {
  const { t, state, money, busy, payInDemo } = useApp();
  const router = useRouter();
  const invoice = state.invoices.find((i) => i.id === id);
  if (!payInDemo || !invoice || balanceOf(invoice) <= 0) return <Empty><Link className="font-medium text-primary underline" href={PATHS.invoices}>{t("inv.back")}</Link></Empty>;
  return (
    <Card className="mx-auto w-full max-w-md text-center">
      <CardHeader><FlaskConical aria-hidden className="mx-auto mb-2 size-8 text-primary" /><CardTitle className="text-xl"><h1>{t("payo.title")}</h1></CardTitle><CardDescription>{t("payo.text")}</CardDescription></CardHeader>
      <CardContent className="space-y-3">
        <p className="text-3xl font-bold tabular-nums">{money(balanceOf(invoice))}</p>
        <p className="text-sm text-muted-foreground">{t("inv.one", { id })} · {state.settings.orgName}</p>
        <Button size="lg" className="w-full" disabled={busy} onClick={async () => { if (await payInDemo(id)) router.replace(`${invoicePath(id)}&paid=1`); }}><CreditCard />{t("payo.confirm", { amount: money(balanceOf(invoice)) })}</Button>
        <Button asChild variant="ghost" className="w-full"><Link href={invoicePath(id)}>{t("payo.back")}</Link></Button>
      </CardContent>
    </Card>
  );
}
export default function PracticePaymentPage() {
  return <RecordPage>{(id) => <Practice id={id} />}</RecordPage>;
}
