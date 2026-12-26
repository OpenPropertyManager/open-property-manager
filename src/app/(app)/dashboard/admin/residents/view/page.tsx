"use client";

import { ArrowLeft, HandCoins, KeyRound, Mail, MapPin, Pencil, Phone, Plus, Wrench } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useApp } from "@/client/app";
import { Empty, PageHeader, StatCard, StatusBadge, Tag } from "@/components/bits";
import { InvoiceBadge } from "@/components/invoice-badge";
import { LeaseDialog } from "@/components/lease-dialog";
import { LogRepairDialog } from "@/components/log-repair";
import { RecordPage } from "@/components/record-page";
import { MoveOutDialog, ResidentDialog } from "@/components/resident-dialogs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { balanceOf, invoicesOf, isOverdue, leaseStatus, rentAt, rentersOf } from "@/core/rent";
import { addressOf, invoiceTotal, isOpen } from "@/core/text";
import { adminHomePath, adminInvoicePath, adminInvoicesFor, adminTicketPath, documentPath, PATHS } from "@/lib/paths";

function List({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode[] }) {
  const { t } = useApp();
  return (
    <Card className="gap-3">
      <CardHeader className="flex items-center justify-between gap-3"><CardTitle><h2>{title}</h2></CardTitle>{action}</CardHeader>
      <CardContent>{children.length ? <ul className="divide-y">{children}</ul> : <p className="text-sm text-muted-foreground">{t("renter.none")}</p>}</CardContent>
    </Card>
  );
}

const Row = ({ href, title, sub, children }: { href?: string; title: string; sub: string; children?: ReactNode }) => (
  <li className="relative flex min-h-12 items-center justify-between gap-3 py-2 text-sm">
    <div className="min-w-0">{href ? <Link href={href} className="font-medium underline-offset-4 after:absolute after:inset-0 hover:underline">{title}</Link> : <span className="font-medium">{title}</span>}<span className="block text-muted-foreground">{sub}</span></div>
    <div className="flex shrink-0 items-center gap-3">{children}</div>
  </li>
);

/** Everything about one renter together: what a manager needs when they call. */
function RenterDetails({ id }: { id: string }) {
  const { t, say, state, money, date, month, today } = useApp();
  const [dialog, setDialog] = useState<"edit" | "leave" | "lease" | "repair">();
  const renter = state.residents.find((r) => r.id === id);
  if (!renter) return <Empty>{t("error.notFound")}<div className="mt-4"><Button asChild><Link href={PATHS.admin.residents}>{t("renter.back")}</Link></Button></div></Empty>;
  const home = state.homes.find((h) => h.id === renter.homeId);
  const leases = state.leases.filter((l) => rentersOf(l).includes(id));
  const lease = leases.find((l) => leaseStatus(l, today) === "active") ?? leases.find((l) => leaseStatus(l, today) === "upcoming") ?? leases[0];
  const invoices = [...invoicesOf(state, id)].sort((a, b) => b.due.localeCompare(a.due));
  const sum = (list: typeof invoices) => list.reduce((n, i) => n + balanceOf(i), 0);
  const late = sum(invoices.filter((i) => isOverdue(i, today)));
  const tickets = state.tickets.filter((x) => x.residentId === id).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const documents = state.documents.filter((d) => d.residentId === id || d.signers?.includes(id));
  const here = renter.status !== "moved_out";

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2"><Link href={PATHS.admin.residents}><ArrowLeft />{t("renter.back")}</Link></Button>
      <PageHeader title={renter.name} subtitle={[t(`resStatus.${renter.status}`), renter.leavingOn && t("res.leaves", { date: date(renter.leavingOn) })].filter(Boolean).join(" · ")}>
        {here && home && <Button onClick={() => setDialog("repair")}><Wrench />{t("log.title")}</Button>}
        {here && <Button variant="outline" onClick={() => setDialog("edit")}><Pencil />{t("common.edit")}</Button>}
        {renter.status === "active" && <Button variant="outline" onClick={() => setDialog("leave")}>{t("res.moveOut")}</Button>}
      </PageHeader>
      <div className="grid grid-cols-2 gap-4 max-md:gap-2 @3xl/main:grid-cols-3 @max-3xl/main:[&>*:nth-child(3)]:col-span-2">
        <StatCard title={t("renter.toPay")} value={money(sum(invoices))} sub={late > 0 ? t("renter.lateSub", { amount: money(late) }) : t("renter.nothingLate")} icon={HandCoins} tone={late > 0 ? "text-red-500" : "text-green-500"} />
        <StatCard title={t("over.repairs")} value={tickets.filter((x) => x.trade && isOpen(x)).length} sub={t("renter.openRepairs", { n: tickets.filter((x) => x.trade).length })} icon={Wrench} tone="text-yellow-500" />
        <StatCard title={t("lease.perMonth")} value={lease ? money(rentAt(lease, today) + lease.serviceCents) : "–"} sub={lease ? `${date(lease.start)} – ${lease.end ? date(lease.end) : t("lease.open")}` : t("renter.noLease")} icon={KeyRound} />
      </div>
      <div className="grid items-start gap-6 @4xl/main:grid-cols-2">
        <Card className="gap-3">
          <CardHeader><CardTitle><h2>{t("renter.contact")}</h2></CardTitle></CardHeader>
          <CardContent className="flex flex-col items-start gap-1">
            {renter.phone && <a className="tap flex! items-center gap-2 underline-offset-4 hover:underline" href={`tel:${renter.phone.replace(/[^+\d]/g, "")}`}><Phone aria-hidden className="size-4 text-muted-foreground" />{renter.phone}</a>}
            <a className="tap flex! items-center gap-2 break-all underline-offset-4 hover:underline" href={`mailto:${renter.email}`}><Mail aria-hidden className="size-4 shrink-0 text-muted-foreground" />{renter.email}</a>
            {home && <Link className="tap flex! items-center gap-2 underline-offset-4 hover:underline" href={adminHomePath(home.id)}><MapPin aria-hidden className="size-4 text-muted-foreground" />{addressOf(home)}, {home.city}</Link>}
          </CardContent>
        </Card>
        <Card className="gap-3">
          <CardHeader className="flex items-center justify-between gap-3"><CardTitle><h2>{t("renter.lease")}</h2></CardTitle>{here && <Button size="sm" variant="outline" onClick={() => setDialog("lease")}>{lease ? <Pencil /> : <Plus />}{t(lease ? "common.edit" : "lease.new")}</Button>}</CardHeader>
          <CardContent className="space-y-1 text-sm">
            {!lease ? <p className="text-muted-foreground">{t("renter.noLease")}</p> : (
              <>
                <p className="flex flex-wrap items-center gap-2">{date(lease.start)} – {lease.end ? date(lease.end) : t("lease.open")}<Tag tone={({ active: "green", upcoming: "blue", ended: "gray" } as const)[leaseStatus(lease, today)]}>{t(`leaseStatus.${leaseStatus(lease, today)}`)}</Tag></p>
                <p className="text-muted-foreground">{t("lease.deposit")}: {money(lease.depositCents)}</p>
                {rentersOf(lease).length > 1 && <p className="text-muted-foreground">{t("lease.others")}: {rentersOf(lease).filter((x) => x !== id).map((x) => state.residents.find((r) => r.id === x)?.name).join(", ")}</p>}
              </>
            )}
          </CardContent>
        </Card>
        <List title={t("renter.invoices")} action={invoices.length > 0 && <Button asChild size="sm" variant="outline"><Link href={adminInvoicesFor(state.residents.find((r) => r.id === lease?.residentId)?.name ?? renter.name)}>{t("renter.allInvoices")}</Link></Button>}>
          {invoices.slice(0, 6).map((i) => <Row key={i.id} href={adminInvoicePath(i.id)} title={i.kind ? t("svc.title") : month(i.month)} sub={`${i.id} · ${t("inv.due")}: ${date(i.due)}`}><span className="tabular-nums">{money(invoiceTotal(i))}</span><InvoiceBadge invoice={i} /></Row>)}
        </List>
        <List title={t("renter.tickets")}>
          {tickets.slice(0, 8).map((x) => <Row key={x.id} href={adminTicketPath(x.id)} title={say(x.title)} sub={`${x.id} · ${date(x.createdAt)}`}><StatusBadge ticket={x} /></Row>)}
        </List>
        <List title={t("nav.documents")}>
          {documents.map((d) => <Row key={d.id} href={documentPath("manager", d.id)} title={say(d.name)} sub={date(d.at)} />)}
        </List>
      </div>
      {dialog === "edit" && <ResidentDialog resident={renter} onClose={() => setDialog(undefined)} />}
      {dialog === "leave" && <MoveOutDialog resident={renter} onClose={() => setDialog(undefined)} />}
      {dialog === "lease" && <LeaseDialog lease={lease} residentId={id} onClose={() => setDialog(undefined)} />}
      {dialog === "repair" && home && <LogRepairDialog homeId={home.id} onClose={() => setDialog(undefined)} />}
    </div>
  );
}

export default function RenterPage() {
  return <RecordPage>{(id) => <RenterDetails id={id} />}</RecordPage>;
}
