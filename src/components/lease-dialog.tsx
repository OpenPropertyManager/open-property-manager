"use client";

import { useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/client/app";
import { fromCents, toCents } from "@/client/money";
import { Check, Choice, Field } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { rentAt } from "@/core/rent";
import { addressOf } from "@/core/text";
import type { Lease } from "@/core/types";

const AMOUNT = "[0-9.,]+";

export function LeaseDialog({ lease, residentId: first, onClose }: { lease?: Lease; residentId?: string; onClose: () => void }) {
  const { t, state, send, busy, today } = useApp();
  const residents = state.residents.filter((r) => r.status !== "moved_out");
  const [residentId, setResidentId] = useState(lease?.residentId ?? first ?? residents[0]?.id ?? "");
  const resident = state.residents.find((r) => r.id === residentId);
  const home = state.homes.find((h) => h.id === (lease?.homeId ?? resident?.homeId));
  const [others, setOthers] = useState(lease?.coIds ?? []);
  const mates = residents.filter((r) => r.id !== residentId && r.homeId === home?.id);
  const money = (id: string, label: string, cents?: number, required = false) => (
    <Field id={id} label={`${label} (€)`}><Input id={id} name={id} inputMode="decimal" pattern={AMOUNT} required={required} defaultValue={cents ? fromCents(cents) : ""} /></Field>
  );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const v = (k: string) => String(f.get(k) ?? "");
            const saved = await send({ type: "lease.save", lease: { id: lease?.id, residentId, coIds: others.filter((id) => mates.some((m) => m.id === id)), start: v("start"), end: v("end"), rentCents: toCents(v("rent")), serviceCents: toCents(v("service")), depositCents: toCents(v("deposit")), dueDay: Number(v("dueDay")) } });
            if (saved) { toast.success(t("common.saved")); onClose(); }
          }}
        >
          <DialogHeader><DialogTitle>{lease ? t("lease.edit") : t("lease.new")}</DialogTitle><DialogDescription>{home ? `${addressOf(home)}, ${home.city}` : t("lease.newText")}</DialogDescription></DialogHeader>
          {lease ? <p className="font-medium">{resident?.name}</p> : (
            <Field id="resident" label={t("ainv.resident")}>
              <Choice id="resident" value={residentId} onChange={setResidentId} options={residents.map((r) => [r.id, r.name] as const).sort((a, b) => a[1].localeCompare(b[1]))} />
            </Field>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="start" label={t("lease.start")}><Input key={residentId} id="start" name="start" type="date" required defaultValue={lease?.start ?? resident?.leaseStart} /></Field>
            <Field id="end" label={`${t("lease.end")} (${t("common.optional")})`}><Input id="end" name="end" type="date" defaultValue={lease?.end} /></Field>
            {money("rent", t("lease.rent"), lease && rentAt(lease, today), true)}
            {money("service", t("ainv.serviceLine"), lease?.serviceCents)}
            {money("deposit", t("lease.deposit"), lease?.depositCents)}
            <Field id="dueDay" label={t("lease.dueDay")}><Input id="dueDay" name="dueDay" type="number" min={1} max={28} required defaultValue={lease?.dueDay ?? 1} /></Field>
          </div>
          <fieldset className="space-y-1">
            <legend className="text-sm font-medium">{t("lease.others")}</legend>
            {mates.map((m) => <Check key={m.id} checked={others.includes(m.id)} onChange={(on) => setOthers(on ? [...others, m.id] : others.filter((x) => x !== m.id))}>{m.name}</Check>)}
            <p className="text-xs text-muted-foreground">{t(mates.length ? "lease.othersHelp" : "lease.noOthers")}</p>
          </fieldset>
          {lease && <p className="text-sm text-muted-foreground">{t("lease.editNote")}</p>}
          <DialogFooter>{lease && !state.invoices.some((i) => i.leaseId === lease.id && (i.status !== "cancelled" || i.payments?.length)) && !state.settlements.some((s) => s.leaseId === lease.id) && <Button type="button" variant="ghost" className="mr-auto text-destructive" disabled={busy} onClick={async () => { if (await send({ type: "lease.remove", leaseId: lease.id })) onClose(); }}>{t("common.remove")}</Button>}<Button type="button" variant="outline" onClick={onClose}>{t("common.cancel")}</Button><Button type="submit" disabled={busy || !residentId}>{t("common.save")}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
