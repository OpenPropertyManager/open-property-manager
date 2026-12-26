"use client";

import { Calculator, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/client/app";
import { fromCents, toCents } from "@/client/money";
import { Check, Choice, Empty, Field, Tag, useMore } from "@/components/bits";
import { ConfirmDialog, FormDialog } from "@/components/form-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { differenceOf, refundOf, settlementDrafts } from "@/core/papers";
import { rentersOf } from "@/core/rent";
import { addressOf } from "@/core/text";
import type { Settlement } from "@/core/types";
import { invoicePath } from "@/lib/paths";

type Row = { id: number; label: string; euros: string; homeIds: string[] };

function useNames() {
  const { state } = useApp();
  return (leaseId: string) => {
    const lease = state.leases.find((l) => l.id === leaseId);
    return lease ? rentersOf(lease).map((id) => state.residents.find((r) => r.id === id)?.name).filter(Boolean).join(", ") : "";
  };
}
function Difference({ s }: { s: Pick<Settlement, "lines" | "advanceCents"> }) {
  const { t, money } = useApp();
  const d = differenceOf(s);
  return <Tag tone={d > 0 ? "yellow" : d < 0 ? "blue" : "gray"}>{d > 0 ? t("svc.pays", { amount: money(d) }) : d < 0 ? t("svc.gets", { amount: money(-d) }) : t("svc.even")}</Tag>;
}

function SettleDialog({ onClose }: { onClose: () => void }) {
  const { t, state, send, money, today } = useApp();
  const nameOf = useNames();
  const homes = [...state.homes].sort((a, b) => addressOf(a).localeCompare(addressOf(b), undefined, { numeric: true }));
  const all = homes.map((h) => h.id);
  const now = Number(today.slice(0, 4));
  const [year, setYear] = useState(now - 1);
  const [rows, setRows] = useState<Row[]>([{ id: 1, label: t("svc.example1"), euros: "", homeIds: all }, { id: 2, label: t("svc.example2"), euros: "", homeIds: all }]);
  const [advances, setAdvances] = useState<Record<string, string>>({});
  const [off, setOff] = useState<string[]>([]);
  const change = (id: number, patch: Partial<Row>) => setRows(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const costs = rows.filter((r) => toCents(r.euros) > 0 && r.homeIds.length).map((r) => ({ label: r.label.trim(), cents: toCents(r.euros), homeIds: r.homeIds }));
  const drafts = settlementDrafts(state, year, costs, today).map((d) => ({ ...d, typed: advances[d.leaseId] ?? fromCents(d.advanceCents) })).map((d) => ({ ...d, advanceCents: d.typed.trim() ? toCents(d.typed) : 0 }));
  const picked = drafts.filter((d) => !off.includes(d.leaseId));
  const ready = costs.length > 0 && costs.every((c) => c.label) && picked.length > 0 && picked.every((d) => d.advanceCents >= 0);
  return (
    <FormDialog
      wide title={t("svc.new")} text={t("svc.text")} confirm={t("svc.confirm", { n: ready ? picked.length : 0 })} disabled={!ready} onClose={onClose}
      onSave={async () => {
        const saved = await send({ type: "service.settle", year, costs, advances: picked.map((d) => ({ leaseId: d.leaseId, cents: d.advanceCents })) });
        if (saved) toast.success(t("svc.done", { n: picked.length }));
        return saved;
      }}
    >
      <div className="max-w-52"><Field id="year" label={t("svc.year")}><Choice id="year" value={String(year)} onChange={(y) => { setYear(Number(y)); setAdvances({}); setOff([]); }} options={[1, 2, 3, 0].map((n) => [String(now - n), String(now - n)])} /></Field></div>
      <fieldset className="space-y-3">
        <legend className="mb-2 font-medium">{t("svc.costs")}</legend>
        {rows.map((r, n) => (
          <div key={r.id} className="space-y-2 rounded-lg border p-3">
            <div className="flex items-center gap-2">
              <Input aria-label={t("svc.cost", { n: n + 1 })} maxLength={60} value={r.label} onChange={(e) => change(r.id, { label: e.target.value })} />
              <Input aria-label={t("svc.costAmount", { n: n + 1 })} className="w-28 shrink-0 text-right" inputMode="decimal" pattern="[0-9.,]+" placeholder="€" value={r.euros} onChange={(e) => change(r.id, { euros: e.target.value })} />
              {rows.length > 1 && <Button type="button" size="icon" variant="ghost" aria-label={`${t("common.remove")}: ${t("svc.cost", { n: n + 1 })}`} onClick={() => setRows(rows.filter((x) => x.id !== r.id))}><Trash2 /></Button>}
            </div>
            <details className="text-sm">
              <summary className="flex min-h-9 max-lg:min-h-11 cursor-pointer items-center text-muted-foreground underline underline-offset-4 max-lg:min-h-11">{t("svc.for", { n: n + 1 })}: {r.homeIds.length === all.length ? t("svc.allHomes", { n: all.length }) : `${r.homeIds.length} / ${all.length}`}</summary>
              <div className="max-h-52 overflow-y-auto pt-1">
                <Check checked={r.homeIds.length === all.length} onChange={(on) => change(r.id, { homeIds: on ? all : [] })}>{t("svc.allHomes", { n: all.length })}</Check>
                {homes.map((h) => <Check key={h.id} checked={r.homeIds.includes(h.id)} onChange={(on) => change(r.id, { homeIds: on ? [...r.homeIds, h.id] : r.homeIds.filter((x) => x !== h.id) })}>{addressOf(h)}</Check>)}
              </div>
            </details>
          </div>
        ))}
        {rows.length < 20 && <Button type="button" variant="outline" size="sm" onClick={() => setRows([...rows, { id: Math.max(...rows.map((r) => r.id)) + 1, label: "", euros: "", homeIds: all }])}><Plus />{t("svc.add")}</Button>}
      </fieldset>
      <section aria-label={t("svc.renters")} className="space-y-2">
        <h3 className="font-medium">{t("svc.renters")}</h3>
        {drafts.length === 0 ? <p className="rounded-lg bg-accent p-3 text-sm text-accent-foreground" role="status">{t("svc.none")}</p> : (
          <ul className="divide-y rounded-lg border">{drafts.map((d) => (
            <li key={d.leaseId} className="space-y-2 p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-x-3"><Check checked={!off.includes(d.leaseId)} onChange={(on) => setOff(on ? off.filter((x) => x !== d.leaseId) : [...off, d.leaseId])}><span className="font-medium">{nameOf(d.leaseId)}</span></Check><Difference s={d} /></div>
              <p className="text-muted-foreground">{t("svc.share", { amount: money(d.lines.reduce((s, l) => s + l.cents, 0)), days: d.days, of: d.of })}</p>
              <label className="flex items-center justify-between gap-3"><span>{t("svc.advance", { name: nameOf(d.leaseId) })}</span><Input className="w-28 shrink-0 text-right" inputMode="decimal" pattern="[0-9.,]+" value={d.typed} onChange={(e) => setAdvances({ ...advances, [d.leaseId]: e.target.value })} /></label>
              {(d.estimated || d.corrected) && <p className="text-xs text-muted-foreground">{t(d.estimated ? "svc.estimated" : "svc.corrected")}</p>}
              {d.shared && <p className="text-xs text-muted-foreground">{t("svc.shared")}</p>}
            </li>
          ))}</ul>
        )}
      </section>
      <p className="text-xs text-muted-foreground">{t("svc.law")}</p>
    </FormDialog>
  );
}

export function ServiceCosts() {
  const { t, state, send, busy, date, money } = useApp();
  const nameOf = useNames();
  const [settling, setSettling] = useState(false);
  const [undoing, setUndoing] = useState<Settlement>();
  const { shown, more } = useMore(state.settlements);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="max-w-xl text-sm text-muted-foreground">{t("svc.law")}</p><Button onClick={() => setSettling(true)}><Calculator />{t("svc.new")}</Button></div>
      <Card className="py-2"><CardContent className="px-3 md:px-6">
        {state.settlements.length === 0 ? <Empty>{t("svc.empty")}</Empty> : (
          <ul className="divide-y">{shown.map((s) => {
            const invoice = state.invoices.find((i) => i.id === s.invoiceId);
            const refund = refundOf(s);
            const touched = s.refundedOn || invoice?.payments?.length || (invoice && invoice.status !== "open");
            return (
              <li key={s.id} className="flex flex-wrap items-center gap-3 py-3">
                <span className="min-w-0 flex-1 basis-52"><span className="block font-medium">{nameOf(s.leaseId)}</span><span className="block text-sm text-muted-foreground">{t("svc.one", { year: String(s.year) })} · {t("svc.total")}: {money(s.lines.reduce((x, l) => x + l.cents, 0))}{invoice && ` · ${invoice.id}`}</span><span className="mt-1.5 flex flex-wrap gap-1.5"><Difference s={s} />{s.refundedOn && <Tag tone="green">{t("svc.paidBack", { date: date(s.refundedOn) })}</Tag>}</span></span>
                <span className="flex gap-2">
                  {refund > 0 && !s.refundedOn && <Button size="sm" variant="outline" disabled={busy} aria-label={`${t("svc.refunded")}: ${nameOf(s.leaseId)}`} onClick={() => send({ type: "service.refunded", settlementId: s.id })}>{t("svc.refunded")}</Button>}
                  {s.refundedOn && !state.statements.some((x) => x.lines.some((l) => l.ref === `refund:${s.id}`)) && <Button size="sm" variant="ghost" disabled={busy} aria-label={`${t("bill.undo")}: ${nameOf(s.leaseId)}`} onClick={() => send({ type: "service.refunded", settlementId: s.id, undo: true })}>{t("bill.undo")}</Button>}
                  {!touched && <Button size="sm" variant="ghost" aria-label={`${t("svc.cancel")}: ${nameOf(s.leaseId)}`} onClick={() => setUndoing(s)}>{t("svc.cancel")}</Button>}
                </span>
              </li>
            );
          })}</ul>
        )}
        {more}
      </CardContent></Card>
      {settling && <SettleDialog onClose={() => setSettling(false)} />}
      {undoing && <ConfirmDialog title={`${t("svc.cancel")}: ${t("svc.one", { year: String(undoing.year) })}`} text={nameOf(undoing.leaseId)} confirm={t("svc.cancel")} onClose={() => setUndoing(undefined)} onConfirm={async () => { if (await send({ type: "service.cancel", settlementId: undoing.id })) toast.success(t("svc.cancelled")); }} />}
    </div>
  );
}

/** What a renter sees: every cost, their share, and what it comes to. */
export function SettlementView({ id }: { id: string }) {
  const { t, state, money, date } = useApp();
  const s = state.settlements.find((x) => x.id === id);
  const home = state.homes.find((h) => h.id === s?.homeId);
  if (!s) return <Empty>{t("error.notFound")}</Empty>;
  const d = differenceOf(s);
  const line = (label: string, cents: number, strong = false) => <tr key={label} className={strong ? "border-t-2 text-base font-bold" : "border-t"}><th scope="row" className={`py-2.5 pr-4 text-left ${strong ? "" : "font-normal"}`}>{label}</th><td className="py-2.5 text-right tabular-nums">{money(cents)}</td></tr>;
  return (
    <>
      <header><h1 className="text-2xl font-bold tracking-tight md:text-3xl">{t("svc.one", { year: String(s.year) })}</h1><p className="text-muted-foreground">{home && addressOf(home)} · {date(s.at)}</p></header>
      <p className="text-sm">{t("svc.days", { days: s.days, of: s.of })}</p>
      <table className="w-full text-sm">
        <tbody>
          {s.lines.map((l) => line(t("svc.line", { label: l.label, total: money(l.total), homes: l.homes }), l.cents))}
          {line(t("svc.total"), s.lines.reduce((x, l) => x + l.cents, 0), true)}
          {line(t("svc.paidAdvance"), -s.advanceCents)}
          {line(d > 0 ? t("svc.paysYou") : d < 0 ? t("svc.getsYou") : t("svc.even"), Math.abs(d), true)}
        </tbody>
      </table>
      {s.refundedOn && <Tag tone="green">{t("svc.paidBack", { date: date(s.refundedOn) })}</Tag>}
      {s.invoiceId && <Button asChild className="print:hidden"><Link href={invoicePath(s.invoiceId)}>{t("inv.one", { id: s.invoiceId })}</Link></Button>}
    </>
  );
}
