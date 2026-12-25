"use client";

import { ArrowLeft, Printer } from "lucide-react";
import Link from "next/link";
import { useApp } from "@/client/app";
import { Empty } from "@/components/bits";
import { InvoiceBadge } from "@/components/invoice-badge";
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

function Print({ id }: { id: string }) {
  const { t, say, state, money, date, month } = useApp();
  const i = state.invoices.find((x) => x.id === id);
  if (!i) return <Empty>{t("error.notFound")}</Empty>;
  const { settings: s } = state;
  const renter = state.residents.find((r) => r.id === i.residentId);
  const home = state.homes.find((h) => h.id === renter?.homeId);
  const line = (label: string, cents: number, strong = false) => <tr className={strong ? "border-t-2 font-bold" : "border-t"}><th scope="row" className={`py-2 text-left ${strong ? "" : "font-normal"}`}>{label}</th><td className="py-2 text-right tabular-nums">{money(cents)}</td></tr>;
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <div className="flex flex-wrap justify-between gap-2 print:hidden">
        <Button asChild variant="ghost" size="sm" className="-ml-2"><Link href={PATHS.invoices}><ArrowLeft />{t("inv.back")}</Link></Button>
        <Button variant="outline" onClick={() => window.print()}><Printer />{t("stmt.print")}</Button>
      </div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><h1 className="text-3xl font-bold tracking-tight">{t("inv.one", { id: i.id })}</h1><p className="mb-2 text-muted-foreground"><span className="capitalize">{month(i.month)}</span> · {t("inv.due")} {date(i.due)}</p><InvoiceBadge invoice={i} /></div>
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
    </div>
  );
}

export const InvoicePage = () => <RecordPage>{(id) => <Print id={id} />}</RecordPage>;
