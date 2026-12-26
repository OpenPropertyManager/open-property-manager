"use client";

import { BellRing, CalendarPlus, CircleCheck, CircleHelp, Clock, Download, FileSpreadsheet, HandCoins, Plus, Receipt, TriangleAlert, Wrench } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/client/app";
import { Choice, Empty, Field, PageHeader, SearchInput, StatCard, Tag, useMore } from "@/components/bits";
import { fromCents, toCents } from "@/client/money";
import { ConfirmDialog, FormDialog, TextDialog } from "@/components/form-dialog";
import { InvoiceBadge } from "@/components/invoice-badge";
import { LedgerDialog } from "@/components/ledger-dialog";
import { ServiceCosts } from "@/components/service-costs";
import { RecordPage } from "@/components/record-page";
import { BankDialog, PaymentDialog, RentRunDialog } from "@/components/rent-dialogs";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { balanceOf, isOverdue, lateFeeFor, leaseStatus, monthTotals, paidCents, rentAt, rentersOf } from "@/core/rent";
import { invoiceTotal } from "@/core/text";
import type { Invoice } from "@/core/types";
import { FileButton } from "@/components/attachments";
import { billChecks } from "@/core/workflow";
import { adminInvoicePath, adminResidentPath, adminTicketPath } from "@/lib/paths";

function AnswerDialog({ invoice, onClose }: { invoice: Invoice; onClose: () => void }) {
  const { t, say, send, busy, money } = useApp();
  const [answer, setAnswer] = useState("");
  const [euros, setEuros] = useState("");
  const cents = toCents(euros);
  const resolve = async (outcome: "corrected" | "upheld") => {
    if (await send({ type: "invoice.resolve", invoiceId: invoice.id, outcome, answer, ...(outcome === "corrected" && { correctionCents: cents }) })) { toast.success(t("ainv.answered")); onClose(); }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{t("ainv.answerTitle", { id: invoice.id })}</DialogTitle><DialogDescription>“{say(invoice.dispute?.reason)}”</DialogDescription></DialogHeader>
        <dl className="space-y-1 rounded-lg bg-background p-3 text-sm">{invoice.lines.map((l, i) => <div key={i} className="flex justify-between"><dt>{say(l.label)}</dt><dd className="tabular-nums">{money(l.cents)}</dd></div>)}<div className="flex justify-between border-t pt-1 font-semibold"><dt>{t("inv.total")}</dt><dd className="tabular-nums">{money(invoiceTotal(invoice))}</dd></div></dl>
        <Field id="answer" label={t("ainv.answerLabel")}><Textarea id="answer" rows={3} maxLength={600} value={answer} onChange={(e) => setAnswer(e.target.value)} /></Field>
        <Field id="correction" label={`${t("ainv.correction")} (${t("common.optional")})`}><Input id="correction" inputMode="decimal" value={euros} onChange={(e) => setEuros(e.target.value)} /></Field>
        <DialogFooter>
          <Button variant="outline" disabled={busy || !answer.trim()} onClick={() => resolve("upheld")}>{t("ainv.uphold")}</Button>
          <Button disabled={busy || !answer.trim() || !(cents > 0)} onClick={() => resolve("corrected")}>{t("ainv.correct")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const AMOUNT = "[0-9.,]+";

function NewInvoiceDialog({ onClose }: { onClose: () => void }) {
  const { t, state, send, today } = useApp();
  const residents = state.residents.filter((r) => r.status !== "moved_out").sort((a, b) => a.name.localeCompare(b.name));
  const [residentId, setResidentId] = useState(residents[0]?.id ?? "");
  const [kind, setKind] = useState("rent");
  const lease = state.leases.find((l) => rentersOf(l).includes(residentId) && leaseStatus(l, today) === "active");
  return (
    <FormDialog
      title={t("ainv.new")} text={t("ainv.newText")} confirm={t("ainv.new")} disabled={!residentId} onClose={onClose}
      onSave={async (v) => {
        const lines = kind === "rent" ? [{ label: t("ainv.rentLine"), cents: toCents(v("rent")) }, { label: t("ainv.serviceLine"), cents: toCents(v("service")), service: true }].filter((l) => l.cents) : [{ label: v("what"), cents: toCents(v("amount")) }];
        const saved = await send({ type: "invoice.create", residentId, rent: kind === "rent", month: v("month"), due: v("due"), lines });
        if (saved) toast.success(t("ainv.created"));
        return saved;
      }}
    >
      <Field id="resident" label={t("ainv.resident")}><Choice id="resident" value={residentId} onChange={setResidentId} options={residents.map((r) => [r.id, r.name])} /></Field>
      <Field id="kind" label={t("ainv.kind")}><Choice id="kind" value={kind} onChange={setKind} options={[["rent", t("ainv.kindRent")], ["other", t("ainv.kindOther")]]} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="month" label={t("inv.month")}><Input id="month" name="month" type="month" required defaultValue={today.slice(0, 7)} /></Field>
        <Field id="due" label={t("inv.due")}><Input id="due" name="due" type="date" required defaultValue={today} /></Field>
        {kind === "rent" ? (
          <><Field id="rent" label={`${t("ainv.rentLine")} (€)`}><Input key={residentId} id="rent" name="rent" required inputMode="decimal" pattern={AMOUNT} defaultValue={lease && fromCents(rentAt(lease, today))} /></Field>
          <Field id="service" label={`${t("ainv.serviceLine")} (€, ${t("common.optional")})`}><Input key={residentId} id="service" name="service" inputMode="decimal" pattern={AMOUNT} defaultValue={lease?.serviceCents ? fromCents(lease.serviceCents) : ""} /></Field></>
        ) : (
          <><Field id="what" label={t("ainv.what")}><Input id="what" name="what" required maxLength={120} /></Field>
          <Field id="amount" label={`${t("inv.amount")} (€)`}><Input id="amount" name="amount" required inputMode="decimal" pattern={AMOUNT} /></Field></>
        )}
      </div>
    </FormDialog>
  );
}

/** An invoice is never edited or deleted: it gets a correction line, or it is cancelled with a reason. */
function ChangeDialog({ invoice, onClose }: { invoice: Invoice; onClose: () => void }) {
  const { t, send, money } = useApp();
  const mayCancel = invoice.status === "open" && !invoice.payments?.length;
  const [kind, setKind] = useState("lower");
  return (
    <FormDialog
      title={t("ainv.changeTitle", { id: invoice.id })} text={t("ainv.changeText")} onClose={onClose}
      onSave={async (v) => {
        const saved = await send(kind === "cancel" ? { type: "invoice.cancel", invoiceId: invoice.id, reason: v("reason") } : { type: "invoice.lower", invoiceId: invoice.id, cents: toCents(v("amount")), reason: v("reason") });
        if (saved) toast.success(t(kind === "cancel" ? "ainv.cancelledOk" : "ainv.loweredOk"));
        return saved;
      }}
    >
      {mayCancel && <Field id="kind" label={t("ainv.change")}><Choice id="kind" value={kind} onChange={setKind} options={[["lower", t("ainv.lower")], ["cancel", t("ainv.cancelInvoice")]]} /></Field>}
      {kind === "lower" && <Field id="amount" label={t("ainv.lowerBy")} help={`${t("inv.total")}: ${money(invoiceTotal(invoice))}`}><Input id="amount" name="amount" required inputMode="decimal" pattern={AMOUNT} /></Field>}
      <Field id="reason" label={t("ainv.reasonSeen")}><Input id="reason" name="reason" required maxLength={120} /></Field>
    </FormDialog>
  );
}

function AdminInvoices({ search }: { search: string }) {
  const { t, say, state, send, busy, money, date, month, session, today } = useApp();
  const [query, setQuery] = useState(search);
  const [filter, setFilter] = useState("all");
  const [changing, setChanging] = useState<Invoice>();
  const [rejecting, setRejecting] = useState<string>();
  const [dialog, setDialog] = useState<"new" | "run" | "bank" | "ledger">();
  const [paying, setPaying] = useState<string>();
  const [answering, setAnswering] = useState<Invoice>();
  // A few years of rent is thousands of invoices, so nothing here is done again for every letter typed.
  const names = useMemo(() => new Map(state.residents.map((r) => [r.id, r.name])), [state.residents]);
  const nameOf = (id: string) => names.get(id) ?? "";
  const invoices = useMemo(() => {
    const rank = { disputed: 0, open: 1, paid: 2, cancelled: 3 } as const;
    const recent = (a: Invoice, b: Invoice) => (a.status === "paid" || a.status === "cancelled" ? b.due.localeCompare(a.due) : a.due.localeCompare(b.due));
    return [...state.invoices].sort((a, b) => rank[a.status] - rank[b.status] || recent(a, b));
  }, [state.invoices]);
  const now = new Date().toISOString();
  const [fee, setFee] = useState<Invoice>();
  const totals = monthTotals(state, today.slice(0, 7), today);
  const questions = invoices.filter((i) => i.status === "disputed").length;
  const review = state.bills.filter((b) => b.status === "review");
  const bills = [...state.bills].sort((a, b) => Number(a.status !== "review") - Number(b.status !== "review") || b.at.localeCompare(a.at));
  const late = invoices.filter((i) => isOverdue(i, today) && !(i.remindedAt.length && Date.parse(now) - Date.parse(i.remindedAt.at(-1)!) < 3 * 864e5));
  const words = useDeferredValue(query.trim().toLowerCase());
  const found = useMemo(() => {
    const months = new Map<string, string>();
    const monthName = (m: string) => months.get(m) ?? months.set(m, month(m).toLowerCase()).get(m)!;
    return invoices.filter((i) =>
      (filter === "all" || (filter === "late" ? isOverdue(i, today) : i.status === filter)) &&
      (!words || `${names.get(i.residentId) ?? ""} ${i.id}`.toLowerCase().includes(words) || monthName(i.month).includes(words)));
  }, [invoices, names, words, filter, today, month]);
  const { shown, more } = useMore(found);
  const billList = useMore(bills);
  const settled = new Set(state.statements.flatMap((s) => s.lines.map((l) => l.ref)));

  return (
    <div className="space-y-6">
      <PageHeader title={t("ainv.title")} subtitle={t("ainv.subtitle")}><Button variant="outline" onClick={() => setDialog("new")}><Plus />{t("ainv.new")}</Button><Button variant="outline" onClick={() => setDialog("ledger")}><Download />{t("ledger.open")}</Button><Button variant="outline" onClick={() => setDialog("bank")}><FileSpreadsheet />{t("bank.open")}</Button><Button onClick={() => setDialog("run")}><CalendarPlus />{t("run.open")}</Button></PageHeader>
      <div className="grid grid-cols-2 gap-4 max-md:gap-2 @3xl/main:grid-cols-4">
        <StatCard title={t("ainv.received")} value={money(totals.received)} sub={t("ainv.receivedSub", { amount: money(totals.charged), month: month(today.slice(0, 7)) })} icon={HandCoins} tone="green" />
        <StatCard title={t("ainv.openAmount")} value={money(totals.outstanding)} sub={month(today.slice(0, 7))} icon={Receipt} />
        <StatCard title={t("ainv.overdue")} value={money(totals.overdue)} sub={t("ainv.overdueSub", { n: totals.late })} icon={Clock} tone="red" />
        <StatCard title={t("ainv.waiting")} value={questions + review.length} sub={t("ainv.waitingSub", { q: questions, b: review.length })} icon={questions ? CircleHelp : Wrench} tone="yellow" />
      </div>
      <Tabs defaultValue="rent">
        <TabsList><TabsTrigger value="rent">{t("ainv.rent")} ({invoices.length})</TabsTrigger><TabsTrigger value="bills">{t("ainv.bills")} ({bills.length})</TabsTrigger><TabsTrigger value="service">{t("svc.title")}</TabsTrigger></TabsList>
        <TabsContent value="service" className="mt-4"><ServiceCosts /></TabsContent>
        <TabsContent value="rent" className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center gap-3"><SearchInput value={query} onChange={setQuery} label={t("ainv.search")} /><div className="w-44 max-sm:w-32"><Choice id="filter" label={t("common.status")} value={filter} onChange={setFilter} options={[["all", t("phase.all")], ["late", t("invStatus.overdue")], ...(["open", "disputed", "paid", "cancelled"] as const).map((x) => [x, t(`invStatus.${x}`)] as const)]} /></div>
          {late.length > 0 && <Button variant="outline" disabled={busy} onClick={async () => { if (await send({ type: "invoices.remind", invoiceIds: late.map((i) => i.id) })) toast.success(t("ainv.remindedAll")); }}><BellRing />{t("ainv.remindAll")} ({late.length})</Button>}</div>
          <Card><CardContent className="px-3 md:px-6">
            {found.length === 0 ? <Empty>{t(invoices.length ? "common.noResults" : "inv.empty")}</Empty> : (
              <Table className="stack">
                <TableHeader><TableRow><TableHead>{t("inv.id")}</TableHead><TableHead className="hidden md:table-cell">{t("inv.month")}</TableHead><TableHead>{t("inv.amount")}</TableHead><TableHead className="hidden lg:table-cell">{t("inv.due")}</TableHead><TableHead>{t("common.status")}</TableHead><TableHead className="text-right">{t("common.actions")}</TableHead></TableRow></TableHeader>
                <TableBody>
                  {shown.map((i) => (
                    <TableRow key={i.id}>
                      <TableCell className="whitespace-normal"><Link href={adminResidentPath(i.residentId)} className="tap font-medium underline-offset-4 hover:underline">{nameOf(i.residentId)}</Link><p className="text-sm text-muted-foreground"><Link href={adminInvoicePath(i.id)} className="tap underline underline-offset-4">{i.id}</Link>{i.remindedAt.length > 0 && ` · ${t("inv.reminded", { date: date(i.remindedAt.at(-1)!) })}`}</p></TableCell>
                      <TableCell className="hidden md:table-cell">{i.kind ? t("svc.title") : month(i.month)}</TableCell>
                      <TableCell className="tabular-nums">{money(invoiceTotal(i))}{i.status !== "paid" && i.status !== "cancelled" && paidCents(i) > 0 && <span className="block text-sm text-muted-foreground">{t("pay.left", { amount: money(balanceOf(i)) })}</span>}{balanceOf(i) < 0 && <span className="block text-sm text-muted-foreground">{t("pay.over", { amount: money(-balanceOf(i)) })}</span>}</TableCell>
                      <TableCell className="hidden lg:table-cell">{date(i.due)}</TableCell>
                      <TableCell><InvoiceBadge invoice={i} /></TableCell>
                      <TableCell><div className="flex flex-wrap gap-2 sm:justify-end">
                        {i.status === "disputed" && <Button size="sm" onClick={() => setAnswering(i)}>{t("ainv.answer")}</Button>}
                        {i.status === "open" && <Button size="sm" variant="outline" disabled={busy} onClick={async () => { if (await send({ type: "invoice.remind", invoiceId: i.id })) toast.success(t(session?.mode === "live" ? "ainv.remindedAll" : "ainv.remindedOk")); }}>{t("ainv.remind")}</Button>}
                        {lateFeeFor(state.settings, i, now) > 0 && <Button size="sm" variant="outline" aria-label={`${t("fee.add")}: ${i.id}`} onClick={() => setFee(i)}>{t("fee.add")}</Button>}
                        {i.status === "open" && <Button size="sm" variant="outline" onClick={() => setPaying(i.id)}>{t("pay.record")}</Button>}
                        {i.status !== "open" && (i.payments?.length ?? 0) > 0 && <Button size="sm" variant="ghost" onClick={() => setPaying(i.id)}>{t(balanceOf(i) < 0 ? "pay.record" : "pay.view")}</Button>}
                        {(i.status === "open" || i.status === "paid") && <Button size="sm" variant="ghost" aria-label={`${t("ainv.change")}: ${i.id}`} onClick={() => setChanging(i)}>{t("ainv.change")}</Button>}
                      </div></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            {more}
          </CardContent></Card>
        </TabsContent>
        <TabsContent value="bills" className="mt-4 space-y-4">
          {bills.length === 0 && <Empty>{t("ainv.noBills")}</Empty>}
          {billList.shown.map((b) => (
            <Card key={b.id} className="gap-3 py-5"><CardContent className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
              <div>
                <p className="font-medium">{state.contractors.find((c) => c.id === b.contractorId)?.name} · <span className="tabular-nums">{money(b.cents)}</span></p>
                <p className="text-sm text-muted-foreground">{t("ainv.billNo")} {b.reference} · <Link className="text-primary underline underline-offset-4" href={adminTicketPath(b.ticketId)}>{b.ticketId}</Link> · {date(b.at)}</p>
                {b.reason && <p className="mt-1 text-sm">“{b.reason}”</p>}
                <ul className="mt-3 space-y-1 text-sm" aria-label={t("ainv.checks")}>{billChecks(state, b.id).map((c, i) => <li key={i} className="flex items-center gap-2">{c.ok ? <CircleCheck className="size-4 shrink-0 text-success" /> : <TriangleAlert className="size-4 shrink-0 text-destructive" />}{say(c.text)}</li>)}</ul>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {b.file && <FileButton file={b.file} name={`${state.contractors.find((c) => c.id === b.contractorId)?.name ?? ""} ${b.reference}`} label={t("file.billOpen", { id: b.reference })} />}
                {b.status === "review" ? (
                  <><Button size="sm" disabled={busy} onClick={() => send({ type: "bill.decide", billId: b.id, approved: true })}>{t("ainv.approve")}</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => setRejecting(b.id)}>{t("ainv.reject")}</Button></>
                ) : <Tag tone={b.status === "rejected" ? "red" : b.status === "paid" ? "green" : "blue"}>{t(`billStatus.${b.status}`)}</Tag>}
                {b.status === "approved" && <Button size="sm" variant="outline" disabled={busy} onClick={() => send({ type: "bill.paid", billId: b.id })}>{t("ainv.billPaid")}</Button>}
                {(b.status === "paid" || (b.status === "approved" && !settled.has(b.id))) && <Button size="sm" variant="ghost" disabled={busy} aria-label={`${t("bill.undo")}: ${b.reference}`} onClick={() => send({ type: "bill.reopen", billId: b.id })}>{t("bill.undo")}</Button>}
              </div>
            </CardContent></Card>
          ))}
          {billList.more}
        </TabsContent>
      </Tabs>
      {dialog === "new" && <NewInvoiceDialog onClose={() => setDialog(undefined)} />}
      {dialog === "run" && <RentRunDialog onClose={() => setDialog(undefined)} />}
      {dialog === "bank" && <BankDialog onClose={() => setDialog(undefined)} />}
      {dialog === "ledger" && <LedgerDialog onClose={() => setDialog(undefined)} />}
      {fee && <ConfirmDialog title={t("fee.title", { amount: money(lateFeeFor(state.settings, fee, now)) })} text={t("fee.text", { name: nameOf(fee.residentId), date: date(fee.remindedAt[0]), id: fee.id })} confirm={t("fee.add")} onClose={() => setFee(undefined)} onConfirm={async () => { if (await send({ type: "invoice.fee", invoiceId: fee.id })) toast.success(t("fee.added")); }} />}
      {paying && <PaymentDialog invoiceId={paying} onClose={() => setPaying(undefined)} />}
      {changing && <ChangeDialog invoice={changing} onClose={() => setChanging(undefined)} />}
      {rejecting && <TextDialog title={t("ainv.rejectTitle")} text={t("ainv.rejectText")} label={t("ainv.rejectReason")} confirm={t("ainv.reject")} onClose={() => setRejecting(undefined)} onSave={(reason) => send({ type: "bill.decide", billId: rejecting, approved: false, reason })} />}
      {answering && <AnswerDialog invoice={answering} onClose={() => setAnswering(undefined)} />}
    </div>
  );
}

export default function AdminInvoicesPage() {
  return <RecordPage name="q">{(q) => <AdminInvoices key={q} search={q} />}</RecordPage>;
}
