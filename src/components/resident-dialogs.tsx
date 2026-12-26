"use client";

import { useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/client/app";
import { Choice, Field } from "@/components/bits";
import { FormDialog } from "@/components/form-dialog";
import { Input } from "@/components/ui/input";
import { balanceOf, invoicesOf, leaseStatus, rentersOf } from "@/core/rent";
import { addressOf } from "@/core/text";
import type { Lang, Resident } from "@/core/types";
import { LANGS } from "@/i18n/catalog";

export function ResidentDialog({ resident, onClose }: { resident?: Resident; onClose: () => void }) {
  const { t, state, send } = useApp();
  const homes = [...state.homes].sort((a, b) => addressOf(a).localeCompare(addressOf(b), undefined, { numeric: true }));
  return (
    <FormDialog
      title={t(resident ? "res.edit" : "res.add")} text={t("res.formText")} onClose={onClose} disabled={!homes.length}
      onSave={async (v) => {
        const saved = await send({ type: "resident.save", resident: { id: resident?.id, name: v("name"), email: v("email"), phone: v("phone"), homeId: v("homeId"), leaseStart: v("leaseStart"), lang: v("lang") as Lang } });
        if (saved) toast.success(t("common.saved"));
        return saved;
      }}
    >
      {!homes.length && <p role="alert" className="text-sm text-destructive">{t("res.noHomes")}</p>}
      <Field id="name" label={t("common.name")}><Input id="name" name="name" required maxLength={120} defaultValue={resident?.name} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="email" label={t("common.email")}><Input id="email" name="email" type="email" required maxLength={120} defaultValue={resident?.email} /></Field>
        <Field id="phone" label={`${t("common.phone")} (${t("common.optional")})`}><Input id="phone" name="phone" type="tel" maxLength={30} defaultValue={resident?.phone} /></Field>
        <Field id="homeId" label={t("col.home")}><Choice id="homeId" initial={resident?.homeId} options={homes.map((h) => [h.id, addressOf(h)])} /></Field>
        <Field id="leaseStart" label={t("res.lease")}><Input id="leaseStart" name="leaseStart" type="date" required defaultValue={resident?.leaseStart.slice(0, 10)} /></Field>
        <Field id="lang" label={t("profile.language")}><Choice id="lang" initial={resident?.lang} options={LANGS.map((l) => [l.id, l.label])} /></Field>
      </div>
    </FormDialog>
  );
}

/** Shows what is still open before someone leaves. */
export function MoveOutDialog({ resident, onClose }: { resident: Resident; onClose: () => void }) {
  const { t, state, send, money, date, today } = useApp();
  const [on, setOn] = useState(today);
  const visits = state.tickets.filter((x) => x.residentId === resident.id && x.trade && x.status !== "closed").length;
  const owed = invoicesOf(state, resident.id).reduce((sum, i) => sum + Math.max(0, balanceOf(i)), 0);
  const lease = state.leases.filter((l) => rentersOf(l).includes(resident.id)).at(-1);
  // With others on the lease it goes on, and so does the deposit.
  const others = lease && leaseStatus(lease, today) !== "ended" ? rentersOf(lease).filter((id) => id !== resident.id).map((id) => state.residents.find((r) => r.id === id)?.name).join(", ") : "";
  const deposit = others ? 0 : (lease?.depositCents ?? 0);
  const notes = [visits > 0 && t("out.visits", { n: visits }), owed > 0 && t("out.owed", { amount: money(owed) }), others && t("out.others", { names: others }), deposit > 0 && t("out.deposit", { amount: money(deposit) })].filter(Boolean);
  return (
    <FormDialog
      title={t("res.moveOutTitle", { name: resident.name })} text={on > today ? t("out.later", { date: date(on) }) : t("res.moveOutText")} confirm={t(on > today ? "out.plan" : "res.moveOut")} onClose={onClose}
      onSave={async () => {
        const saved = await send({ type: "resident.moveOut", residentId: resident.id, on });
        if (saved) toast.success(on > today ? t("out.planned", { date: date(on) }) : t("common.saved"));
        return saved;
      }}
    >
      <Field id="on" label={t("out.date")}><Input id="on" type="date" required min={today} value={on} onChange={(e) => setOn(e.target.value || today)} /></Field>
      {notes.length > 0 && <ul className="list-disc space-y-1 rounded-lg bg-accent p-3 pl-7 text-sm text-accent-foreground">{notes.map((n) => <li key={String(n)}>{n}</li>)}</ul>}
    </FormDialog>
  );
}
