"use client";

import { FileSpreadsheet, Trash2 } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/client/app";
import { fromCents, toCents } from "@/client/money";
import { Choice, Field, Tag } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { balanceOf, increaseChecks, invoicesOf, matchPayments, openCharges, paymentRows, readBankFile, rentersOf, sampleStatement, type Match } from "@/core/rent";
import type { Invoice } from "@/core/types";

/** The first day of a month, some months from a day. */
const monthFrom = (day: string, n: number) => new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1 + n, 1)).toISOString().slice(0, 7);
const box = "size-4 accent-primary";

/** Shows every charge before it is made. Months that were charged already do not come back. */
export function RentRunDialog({ onClose }: { onClose: () => void }) {
  const { t, say, state, send, busy, money, date, today } = useApp();
  // From the 15th, the next month is the one to prepare.
  const [month, setMonth] = useState(monthFrom(today, Number(today.slice(8)) >= 15 ? 1 : 0));
  const [off, setOff] = useState<string[]>([]);
  const charges = openCharges(state, month);
  const picked = charges.filter((c) => !off.includes(c.lease.id));
  const sum = (c: (typeof charges)[number]) => c.lines.reduce((s, l) => s + l.cents, 0);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>{t("run.title")}</DialogTitle><DialogDescription>{t("run.text")}</DialogDescription></DialogHeader>
        <Field id="month" label={t("inv.month")}><Input id="month" type="month" required value={month} onChange={(e) => { setMonth(e.target.value); setOff([]); }} className="max-w-52" /></Field>
        {charges.length === 0 ? <p className="rounded-lg bg-accent p-3 text-sm text-accent-foreground" role="status">{t("run.none")}</p> : (
          <ul className="divide-y rounded-lg border">
            {charges.map((c) => (
              <li key={c.lease.id}><label className="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2 text-sm">
                <input type="checkbox" className={box} checked={!off.includes(c.lease.id)} onChange={(e) => setOff(e.target.checked ? off.filter((x) => x !== c.lease.id) : [...off, c.lease.id])} />
                <span className="flex-1"><span className="font-medium">{state.residents.find((r) => r.id === c.lease.residentId)?.name}</span><span className="block text-muted-foreground">{c.lines.map((l) => say(l.label)).join(" + ")} · {t("inv.due")} {date(c.due)}</span>{!rentersOf(c.lease).some((id) => state.residents.find((r) => r.id === id)?.status === "active") && <span className="block">{t("run.noAccount")}</span>}</span>
                <span className="tabular-nums">{money(sum(c))}</span>
              </label></li>
            ))}
          </ul>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t("common.cancel")}</Button>
          <Button disabled={busy || !picked.length} onClick={async () => { if (await send({ type: "rent.run", month, leaseIds: picked.map((c) => c.lease.id) })) { toast.success(t("run.done", { n: picked.length })); onClose(); } }}>{t("run.confirm", { n: picked.length, amount: money(picked.reduce((s, c) => s + sum(c), 0)) })}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Announces a rent increase. Leases with a warning are left out until someone picks them. */
export function RaiseDialog({ onClose }: { onClose: () => void }) {
  const { t, say, state, send, busy, money, today } = useApp();
  const [month, setMonth] = useState(monthFrom(today, 2));
  const [percent, setPercent] = useState("");
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const bp = toCents(percent);
  const from = `${month}-01`;
  const checks = /^\d{4}-\d{2}$/.test(month) && from > today ? increaseChecks(state, from, bp > 0 ? bp : 0) : [];
  const chosen = checks.filter((c) => !c.blocked && (picked[c.lease.id] ?? !c.warning));
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>{t("raise.open")}</DialogTitle><DialogDescription>{t("raise.text")}</DialogDescription></DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="from" label={t("raise.from")}><Input id="from" type="month" required min={today.slice(0, 7)} value={month} onChange={(e) => { setMonth(e.target.value); setPicked({}); }} /></Field>
          <Field id="percent" label={t("raise.percent")}><Input id="percent" inputMode="decimal" placeholder="2,5" value={percent} onChange={(e) => setPercent(e.target.value)} /></Field>
        </div>
        <p className="text-sm text-muted-foreground">{t("raise.law")}</p>
        {checks.length === 0 ? <p className="rounded-lg bg-accent p-3 text-sm text-accent-foreground" role="status">{t("raise.none")}</p> : (
          <ul className="divide-y rounded-lg border">
            {checks.map((c) => (
              <li key={c.lease.id}><label className="flex min-h-12 items-center gap-3 px-3 py-2 text-sm">
                <input type="checkbox" className={box} disabled={Boolean(c.blocked)} checked={chosen.includes(c)} onChange={(e) => setPicked({ ...picked, [c.lease.id]: e.target.checked })} />
                <span className="flex-1"><span className="font-medium">{state.residents.find((r) => r.id === c.lease.residentId)?.name}</span>{(c.blocked ?? c.warning) && <span className="block text-muted-foreground">{say(c.blocked ?? c.warning)}</span>}</span>
                <span className="text-right tabular-nums">{money(c.from)}{bp > 0 && !c.blocked && <span className="block font-medium">{money(c.to)}</span>}</span>
              </label></li>
            ))}
          </ul>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t("common.cancel")}</Button>
          <Button disabled={busy || !chosen.length || bp < 1} onClick={async () => { if (await send({ type: "rent.increase", from, bp, leaseIds: chosen.map((c) => c.lease.id) })) { toast.success(t("raise.done", { n: chosen.length })); onClose(); } }}>{t("raise.confirm", { n: chosen.length })}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function PaymentDialog({ invoiceId, onClose }: { invoiceId: string; onClose: () => void }) {
  const { t, state, send, busy, money, date, month, today } = useApp();
  const invoice = state.invoices.find((i) => i.id === invoiceId) as Invoice;
  const balance = balanceOf(invoice);
  const others = invoicesOf(state, invoice.residentId).filter((i) => i.status === "open" && i.id !== invoice.id && balanceOf(i) > 0);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{t("pay.title", { id: invoice.id })}</DialogTitle><DialogDescription>{state.residents.find((r) => r.id === invoice.residentId)?.name} · {t("pay.left", { amount: money(Math.max(0, balance)) })}</DialogDescription></DialogHeader>
        {(invoice.payments ?? []).length > 0 && (
          <ul className="divide-y rounded-lg border text-sm">
            {invoice.payments!.map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-3 py-1.5"><span className="min-w-0 flex-1"><span className="tabular-nums">{money(p.cents)}</span><span className="block truncate text-muted-foreground">{[date(p.on), p.moved ? t("credit.moved", { id: p.moved }) : p.cents < 0 && t("pay.back"), p.reference].filter(Boolean).join(" · ")}</span></span>
                <Button size="icon" variant="ghost" disabled={busy} aria-label={`${t("pay.undo")}: ${money(p.cents)}`} onClick={() => send({ type: "payment.remove", invoiceId, paymentId: p.id })}><Trash2 /></Button></li>
            ))}
          </ul>
        )}
        {balance < 0 && invoice.status !== "disputed" && (
          <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); const to = String(new FormData(e.currentTarget).get("to")); if (await send({ type: "credit.use", invoiceId, to: to === "back" ? undefined : to })) { toast.success(t("common.saved")); onClose(); } }}>
            <p className="rounded-lg bg-accent p-3 text-sm text-accent-foreground">{t("credit.title", { amount: money(-balance) })}</p>
            <Field id="to" label={t("credit.use")}><Choice id="to" options={[...others.map((i) => [i.id, `${i.id} · ${month(i.month)} · ${money(balanceOf(i))}`] as const), ["back", t("credit.back")]]} /></Field>
            <DialogFooter><Button type="button" variant="outline" onClick={onClose}>{t("common.cancel")}</Button><Button type="submit" disabled={busy}>{t("credit.save")}</Button></DialogFooter>
          </form>
        )}
        {balance > 0 && (
          <form
            key={balance}
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              if (await send({ type: "payments.record", rows: [{ invoiceId, cents: toCents(f.get("amount")), on: String(f.get("on")), reference: String(f.get("reference")) }] })) { toast.success(t("pay.done")); onClose(); }
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="amount" label={`${t("inv.amount")} (€)`}><Input id="amount" name="amount" required inputMode="decimal" pattern="[0-9.,]+" defaultValue={fromCents(balance)} /></Field>
              <Field id="on" label={t("pay.date")}><Input id="on" name="on" type="date" required max={today} defaultValue={today} /></Field>
            </div>
            <Field id="reference" label={`${t("pay.reference")} (${t("common.optional")})`}><Input id="reference" name="reference" maxLength={120} /></Field>
            <DialogFooter><Button type="button" variant="outline" onClick={onClose}>{t("common.cancel")}</Button><Button type="submit" disabled={busy}>{t("pay.record")}</Button></DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function BankDialog({ onClose }: { onClose: () => void }) {
  const { t, say, state, send, busy, money, date, today } = useApp();
  const file = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  /** What the manager changed: another invoice, or "" for none. Untouched lines follow the match. */
  const [choice, setChoice] = useState<Record<string, string>>({});
  const read = useMemo(() => (text ? readBankFile(text) : null), [text]);
  const matches = useMemo(() => (read ? matchPayments(state, read.lines) : []), [read, state]);
  const open = state.invoices.filter((i) => i.status !== "paid" && balanceOf(i) > 0);
  const nameOf = (i?: Invoice) => state.residents.find((r) => r.id === i?.residentId)?.name ?? "";
  const load = (s: string) => { setText(s); setChoice({}); };

  const MATCH = "match";
  const chosen = (m: Match) => choice[m.line.bankId] ?? (m.sure ? MATCH : "");
  const rows = matches.flatMap((m) => {
    const c = chosen(m);
    if (!c || m.known) return [];
    return c === MATCH ? paymentRows(m) : paymentRows({ ...m, parts: [{ invoiceId: c, cents: m.line.cents }] });
  });
  // Two lines may point at the same invoice after a change by hand.
  const over = open.filter((i) => rows.filter((r) => r.invoiceId === i.id).reduce((s, r) => s + r.cents, 0) > balanceOf(i));
  const count = new Set(rows.map((r) => r.bankId)).size;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader><DialogTitle>{t("bank.title")}</DialogTitle><DialogDescription>{t("bank.text")}</DialogDescription></DialogHeader>
        <div className="flex flex-wrap gap-2">
          <input ref={file} type="file" accept=".csv,.xml,text/csv,text/xml,application/xml" className="hidden" tabIndex={-1} data-testid="bank-file" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f && f.size < 2_000_000) load(await f.text()); else if (f) toast.error(t("error.import")); }} />
          <Button variant="outline" onClick={() => file.current?.click()}><FileSpreadsheet />{t("bank.file")}</Button>
          <Button variant="outline" onClick={() => load(sampleStatement(state, today))}>{t("imp.sample")}</Button>
        </div>
        {read?.error && <p role="alert" className="text-sm text-destructive">{say(read.error)}</p>}
        {read && !read.error && (
          <div className="min-w-0 space-y-2">
            <p className="text-sm font-medium" role="status">{t("bank.summary", { n: matches.length, sure: matches.filter((m) => m.sure).length })}{read.skipped > 0 && ` ${t("bank.skipped", { n: read.skipped })}`}</p>
            <div className="max-h-96 overflow-auto rounded-lg border max-sm:max-h-none max-sm:px-3" tabIndex={0} role="region" aria-label={t("bank.title")}>
              <Table className="stack">
                <TableHeader><TableRow><TableHead>{t("bank.line")}</TableHead><TableHead>{t("inv.amount")}</TableHead><TableHead>{t("bank.pays")}</TableHead></TableRow></TableHeader>
                <TableBody>
                  {matches.map((m) => (
                    <TableRow key={m.line.bankId}>
                      <TableCell className="max-w-64 whitespace-normal max-sm:flex-1 max-sm:basis-0!"><span className="font-medium break-words">{m.line.name || "–"}</span><span className="block text-xs break-words text-muted-foreground">{date(m.line.on)}{m.line.text && ` · ${m.line.text}`}</span></TableCell>
                      <TableCell className="tabular-nums max-sm:self-start max-sm:font-medium">{money(m.line.cents)}</TableCell>
                      <TableCell className="whitespace-normal max-sm:w-full">
                        {!m.known && (
                          <select aria-label={`${t("bank.pays")}: ${m.line.name}`} className="mb-1 h-9 max-lg:h-11 w-full min-w-48 rounded-md border bg-card px-2 text-sm" value={chosen(m)} onChange={(e) => setChoice({ ...choice, [m.line.bankId]: e.target.value })}>
                            <option value="">{t("bank.ignore")}</option>
                            {m.parts.length > 0 && <option value={MATCH}>{m.parts.map((p) => p.invoiceId).join(" + ")} · {nameOf(open.find((i) => i.id === m.parts[0].invoiceId))}</option>}
                            {open.filter((i) => !(m.parts.length === 1 && m.parts[0].invoiceId === i.id)).map((i) => <option key={i.id} value={i.id}>{i.id} · {nameOf(i)} · {money(balanceOf(i))}</option>)}
                          </select>
                        )}
                        <div><Tag tone={m.sure ? "green" : m.parts.length ? "yellow" : "gray"}>{say(m.why)}</Tag></div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {over.length > 0 && <p role="status" className="text-sm">{over.map((i) => i.id).join(", ")}: {t("pay.moreThanOwed")}</p>}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t("common.cancel")}</Button>
          <Button disabled={busy || !rows.length || rows.length > 500} onClick={async () => { if (await send({ type: "payments.record", rows })) { toast.success(t("bank.done", { n: count })); onClose(); } }}>{t("bank.confirm", { n: count })}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
