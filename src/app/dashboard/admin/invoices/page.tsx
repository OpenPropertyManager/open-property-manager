"use client";

import { CalendarPlus, CircleCheck, CircleHelp, Clock, FileSpreadsheet, HandCoins, Plus, Receipt, TriangleAlert, Wrench } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/client/app";
import { Empty, Field, PageHeader, StatCard, Tag } from "@/components/bits";
import { toCents } from "@/client/money";
import { InvoiceBadge } from "@/components/invoice-badge";
import { BankDialog, PaymentDialog, RentRunDialog } from "@/components/rent-dialogs";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { balanceOf, monthTotals, paidCents } from "@/core/rent";
import { invoiceTotal } from "@/core/text";
import type { Invoice } from "@/core/types";
import { billChecks } from "@/core/workflow";
import { adminTicketPath } from "@/lib/paths";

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

function NewInvoiceDialog({ onClose }: { onClose: () => void }) {
  const { t, state, send, busy } = useApp();
  const residents = state.residents.filter((r) => r.status !== "moved_out");
  const [residentId, setResidentId] = useState(residents[0]?.id ?? "");
  const today = new Date().toISOString();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const lines = [{ label: t("ainv.rentLine"), cents: toCents(f.get("rent")) }, { label: t("ainv.serviceLine"), cents: toCents(f.get("service")) }].filter((l) => l.cents);
            if (await send({ type: "invoice.create", residentId, month: String(f.get("due")).slice(0, 7), due: String(f.get("due")), lines })) { toast.success(t("ainv.created")); onClose(); }
          }}
        >
          <DialogHeader><DialogTitle>{t("ainv.new")}</DialogTitle><DialogDescription>{t("ainv.newText")}</DialogDescription></DialogHeader>
          <Field id="resident" label={t("ainv.resident")}>
            <Select value={residentId} onValueChange={setResidentId}><SelectTrigger id="resident" className="w-full"><SelectValue /></SelectTrigger><SelectContent>{residents.map((r) => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}</SelectContent></Select>
          </Field>
          <Field id="due" label={t("inv.due")}><Input id="due" name="due" type="date" required defaultValue={today.slice(0, 10)} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="rent" label={`${t("ainv.rentLine")} (€)`}><Input id="rent" name="rent" required inputMode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" /></Field>
            <Field id="service" label={`${t("ainv.serviceLine")} (€, ${t("common.optional")})`}><Input id="service" name="service" inputMode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" /></Field>
          </div>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>{t("common.cancel")}</Button><Button type="submit" disabled={busy || !residentId}>{t("ainv.new")}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function AdminInvoicesPage() {
  const { t, say, state, send, busy, money, date, month } = useApp();
  const [dialog, setDialog] = useState<"new" | "run" | "bank">();
  const [paying, setPaying] = useState<string>();
  const [answering, setAnswering] = useState<Invoice>();
  const rank = { disputed: 0, open: 1, paid: 2 } as const;
  const invoices = [...state.invoices].sort((a, b) => rank[a.status] - rank[b.status] || a.due.localeCompare(b.due));
  const now = new Date().toISOString();
  const totals = monthTotals(state, now.slice(0, 7), now.slice(0, 10));
  const questions = invoices.filter((i) => i.status === "disputed").length;
  const review = state.bills.filter((b) => b.status === "review");
  const bills = [...state.bills].sort((a, b) => Number(a.status !== "review") - Number(b.status !== "review") || b.at.localeCompare(a.at));
  const nameOf = (id: string) => state.residents.find((r) => r.id === id)?.name ?? "";

  return (
    <div className="space-y-6">
      <PageHeader title={t("ainv.title")} subtitle={t("ainv.subtitle")}><Button variant="outline" onClick={() => setDialog("new")}><Plus />{t("ainv.new")}</Button><Button variant="outline" onClick={() => setDialog("bank")}><FileSpreadsheet />{t("bank.open")}</Button><Button onClick={() => setDialog("run")}><CalendarPlus />{t("run.open")}</Button></PageHeader>
      <div className="grid grid-cols-2 gap-4 @3xl/main:grid-cols-4">
        <StatCard title={t("ainv.received")} value={money(totals.received)} sub={t("ainv.receivedSub", { amount: money(totals.charged), month: month(now.slice(0, 7)) })} icon={HandCoins} tone="text-green-500" />
        <StatCard title={t("ainv.openAmount")} value={money(totals.outstanding)} sub={month(now.slice(0, 7))} icon={Receipt} />
        <StatCard title={t("ainv.overdue")} value={money(totals.overdue)} sub={t("ainv.overdueSub", { n: totals.late })} icon={Clock} tone="text-red-500" />
        <StatCard title={t("ainv.waiting")} value={questions + review.length} sub={t("ainv.waitingSub", { q: questions, b: review.length })} icon={questions ? CircleHelp : Wrench} tone="text-yellow-500" />
      </div>
      <Tabs defaultValue="rent">
        <TabsList className="h-auto flex-wrap"><TabsTrigger value="rent">{t("ainv.rent")} ({invoices.length})</TabsTrigger><TabsTrigger value="bills">{t("ainv.bills")} ({bills.length})</TabsTrigger></TabsList>
        <TabsContent value="rent" className="mt-4">
          <Card><CardContent className="px-3 md:px-6">
            {invoices.length === 0 ? <Empty>{t("inv.empty")}</Empty> : (
              <Table>
                <TableHeader><TableRow><TableHead>{t("inv.id")}</TableHead><TableHead className="hidden md:table-cell">{t("inv.month")}</TableHead><TableHead>{t("inv.amount")}</TableHead><TableHead className="hidden lg:table-cell">{t("inv.due")}</TableHead><TableHead className="hidden sm:table-cell">{t("common.status")}</TableHead><TableHead className="text-right">{t("common.actions")}</TableHead></TableRow></TableHeader>
                <TableBody>
                  {invoices.map((i) => (
                    <TableRow key={i.id}>
                      <TableCell className="whitespace-normal"><p className="font-medium">{nameOf(i.residentId)}</p><p className="text-sm text-muted-foreground">{i.id}{i.remindedAt.length > 0 && ` · ${t("inv.reminded", { date: date(i.remindedAt.at(-1)!) })}`}</p></TableCell>
                      <TableCell className="hidden md:table-cell">{month(i.month)}</TableCell>
                      <TableCell className="tabular-nums">{money(invoiceTotal(i))}{i.status !== "paid" && paidCents(i) > 0 && <span className="block text-sm text-muted-foreground">{t("pay.left", { amount: money(balanceOf(i)) })}</span>}</TableCell>
                      <TableCell className="hidden lg:table-cell">{date(i.due)}</TableCell>
                      <TableCell className="hidden sm:table-cell"><InvoiceBadge invoice={i} /></TableCell>
                      <TableCell><div className="flex flex-wrap justify-end gap-2">
                        {i.status === "disputed" && <Button size="sm" onClick={() => setAnswering(i)}>{t("ainv.answer")}</Button>}
                        {i.status === "open" && <Button size="sm" variant="outline" disabled={busy} onClick={async () => { if (await send({ type: "invoice.remind", invoiceId: i.id })) toast.success(t("ainv.remindedOk")); }}>{t("ainv.remind")}</Button>}
                        {i.status === "open" && <Button size="sm" variant="outline" onClick={() => setPaying(i.id)}>{t("pay.record")}</Button>}
                        {i.status !== "open" && (i.payments?.length ?? 0) > 0 && <Button size="sm" variant="ghost" onClick={() => setPaying(i.id)}>{t("pay.view")}</Button>}
                      </div></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent></Card>
        </TabsContent>
        <TabsContent value="bills" className="mt-4 space-y-4">
          {bills.map((b) => (
            <Card key={b.id} className="gap-3 py-5"><CardContent className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
              <div>
                <p className="font-medium">{state.contractors.find((c) => c.id === b.contractorId)?.name} · <span className="tabular-nums">{money(b.cents)}</span></p>
                <p className="text-sm text-muted-foreground">{t("ainv.billNo")} {b.reference} · <Link className="text-primary underline underline-offset-4" href={adminTicketPath(b.ticketId)}>{b.ticketId}</Link> · {date(b.at)}</p>
                <ul className="mt-3 space-y-1 text-sm" aria-label={t("ainv.checks")}>{billChecks(state, b.id).map((c, i) => <li key={i} className="flex items-center gap-2">{c.ok ? <CircleCheck className="size-4 shrink-0 text-success" /> : <TriangleAlert className="size-4 shrink-0 text-destructive" />}{say(c.text)}</li>)}</ul>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {b.status === "review" ? (
                  <><Button size="sm" disabled={busy} onClick={() => send({ type: "bill.decide", billId: b.id, approved: true })}>{t("ainv.approve")}</Button><Button size="sm" variant="outline" disabled={busy} onClick={() => send({ type: "bill.decide", billId: b.id, approved: false })}>{t("ainv.reject")}</Button></>
                ) : <Tag tone={b.status === "approved" ? "green" : "red"}>{t(`billStatus.${b.status}`)}</Tag>}
              </div>
            </CardContent></Card>
          ))}
        </TabsContent>
      </Tabs>
      {dialog === "new" && <NewInvoiceDialog onClose={() => setDialog(undefined)} />}
      {dialog === "run" && <RentRunDialog onClose={() => setDialog(undefined)} />}
      {dialog === "bank" && <BankDialog onClose={() => setDialog(undefined)} />}
      {paying && <PaymentDialog invoiceId={paying} onClose={() => setPaying(undefined)} />}
      {answering && <AnswerDialog invoice={answering} onClose={() => setAnswering(undefined)} />}
    </div>
  );
}
