"use client";

import { ArrowLeft, CircleCheck, Loader2, Printer } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useApp } from "@/client/app";
import { Empty } from "@/components/bits";
import { InvoiceBadge } from "@/components/invoice-badge";
import { PdfButton } from "@/components/papers";
import { PayButton } from "@/components/pay-button";
import { RecordPage } from "@/components/record-page";
import { Button } from "@/components/ui/button";
import { balanceOf, paidCents } from "@/core/rent";
import { addressOf, invoiceTotal } from "@/core/text";
import type { Invoice } from "@/core/types";
import { PATHS } from "@/lib/paths";

export function HowToPay({ invoice }: { invoice: Invoice }) {
  const { t, state, money, date } = useApp();
  const { iban, orgName } = state.settings;
  if (!iban || balanceOf(invoice) <= 0) return null;
  return <p className="rounded-lg border p-3 text-sm">{t("inv.howToPay", { amount: money(balanceOf(invoice)), iban: iban.replace(/(.{4})(?=.)/g, "$1 "), name: orgName, id: invoice.id, date: date(invoice.due) })}</p>;
}

/** After the payment page. The provider tells the server, and that can take a moment. */
function PaymentNotice({ invoice }: { invoice: Invoice }) {
  const { t } = useApp();
  const back = useSearchParams().get("paid") === "1";
  const [late, setLate] = useState(false);
  useEffect(() => { const timer = setTimeout(() => setLate(true), 45_000); return () => clearTimeout(timer); }, []);
  if (!back) return null;
  const paid = balanceOf(invoice) <= 0;
  return <p role="status" className="flex items-start gap-3 rounded-lg bg-accent p-3 text-accent-foreground print:hidden">{paid ? <CircleCheck className="mt-0.5 size-5 shrink-0 text-success" /> : !late && <Loader2 className="mt-0.5 size-5 shrink-0 animate-spin" />}{paid ? t("payo.done", { id: invoice.id }) : t(late ? "payo.notYet" : "payo.waiting")}</p>;
}

function Print({ id }: { id: string }) {
  const { t, say, state, money, date, month, actor, lang } = useApp();
  const office = actor.role === "manager";
  const i = state.invoices.find((x) => x.id === id);
  if (!i) return <Empty>{t("error.notFound")}</Empty>;
  const { settings: s } = state;
  const renter = state.residents.find((r) => r.id === i.residentId);
  const home = state.homes.find((h) => h.id === (state.leases.find((l) => l.id === i.leaseId)?.homeId ?? renter?.homeId));
  const line = (label: string, cents: number, strong = false) => <tr className={strong ? "border-t-2 font-bold" : "border-t"}><th scope="row" className={`py-2 text-left ${strong ? "" : "font-normal"}`}>{label}</th><td className="py-2 text-right tabular-nums">{money(cents)}</td></tr>;
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 sheet">
      <div className="flex flex-wrap justify-between gap-2 print:hidden">
        <Button asChild variant="ghost" size="sm" className="-ml-2 lg:hidden"><Link href={office ? PATHS.admin.invoices : PATHS.invoices}><ArrowLeft />{t("inv.back")}</Link></Button>
        <div className="flex gap-2"><PdfButton name={t("inv.one", { id: i.id })} make={(m) => m.invoicePdf(state, i, lang)} /><Button variant="outline" size="icon" aria-label={t("stmt.print")} onClick={() => window.print()}><Printer /></Button></div>
      </div>
      <PaymentNotice invoice={i} />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><h1 className="text-2xl font-bold tracking-tight">{t("inv.one", { id: i.id })}</h1><p className="mb-2 text-muted-foreground"><span className="capitalize">{i.kind ? t("svc.title") : month(i.month)}</span> · {t("inv.due")} {date(i.due)}</p><InvoiceBadge invoice={i} /></div>
        <address className="text-sm text-muted-foreground not-italic"><span className="font-medium text-foreground">{s.orgName}</span><br />{s.address}<br />{s.email}</address>
      </div>
      <address className="not-italic">{renter?.name}{home && <><br />{addressOf(home)}<br />{home.postalCode} {home.city}</>}</address>
      <table className="w-full text-sm">
        <tbody>{i.lines.map((l, n) => <tr key={n} className="border-t"><th scope="row" className="py-2 text-left font-normal">{say(l.label)}</th><td className="py-2 text-right tabular-nums">{money(l.cents)}</td></tr>)}</tbody>
        <tbody>
          {line(t("inv.total"), invoiceTotal(i), true)}
          {paidCents(i) > 0 && line(t("pay.received"), paidCents(i))}
          {paidCents(i) > 0 && balanceOf(i) > 0 && line(t("pay.toPay"), balanceOf(i), true)}
        </tbody>
      </table>
      {i.status === "open" && <HowToPay invoice={i} />}
      {!office && <div className="print:hidden"><PayButton invoice={i} /></div>}
    </div>
  );
}

export const InvoicePage = () => <RecordPage>{(id) => <Print id={id} />}</RecordPage>;
