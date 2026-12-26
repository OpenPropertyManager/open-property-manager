"use client";

import { Bot, CreditCard, Users } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/client/app";
import { AppError, call } from "@/client/backends";
import { fromCents, toCents } from "@/client/money";
import { Field, PageHeader } from "@/components/bits";
import { ConfirmDialog } from "@/components/form-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { DEFAULT_ZONE } from "@/core/time";
import type { Colleague } from "@/server/team";

/** Who else can manage. Someone you invite gets the same rights as you. */
function Team() {
  const { t } = useApp();
  const [team, setTeam] = useState<Colleague[]>([]);
  const [removing, setRemoving] = useState<Colleague>();
  const load = useCallback(() => call<Colleague[]>("/api/team").then(setTeam).catch(() => toast.error(t("error.unknown"))), []); // eslint-disable-line react-hooks/exhaustive-deps -- once, not on every new `t`
  useEffect(() => void load(), [load]);
  const [email, setEmail] = useState("");
  const [waiting, setWaiting] = useState(false);
  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2"><Users className="h-5 w-5" />{t("team.title")}</CardTitle></CardHeader>
      <CardContent className="space-y-6">
        <ul className="divide-y rounded-lg border">
          {team.map((c) => (
            <li key={c.id} className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
              <span className="min-w-0 flex-1 break-words">{c.email}{(c.you || c.waiting) && <span className="text-sm text-muted-foreground"> · {t(c.you ? "team.you" : "team.waiting")}</span>}</span>
              {!c.you && <Button size="sm" variant="outline" aria-label={`${t("team.remove")}: ${c.email}`} onClick={() => setRemoving(c)}>{t("team.remove")}</Button>}
            </li>
          ))}
        </ul>
        {removing && <ConfirmDialog title={t("team.remove")} text={t("team.removeText", { email: removing.email })} onClose={() => setRemoving(undefined)} onConfirm={async () => {
          try {
            await call("/api/team", { method: "DELETE", body: JSON.stringify({ id: removing.id }) });
            toast.success(t("team.removed"));
          } catch (err) {
            toast.error(t(err instanceof AppError ? err.key : "error.unknown"));
          }
          await load();
        }} />}
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setWaiting(true);
            try {
              const { url, mailed } = await call<{ url: string; mailed: boolean }>("/api/invitations", { method: "POST", body: JSON.stringify({ role: "manager", email }) });
              await navigator.clipboard.writeText(url);
              toast.success(mailed ? t("res.mailed", { email }) : t("res.copied"));
              setEmail("");
              await load();
            } catch (err) {
              toast.error(t(err instanceof AppError ? err.key : "error.unknown"));
            }
            setWaiting(false);
          }}
        >
          <Field id="colleague" label={t("set.colleague")} help={t("set.colleagueText")}><Input id="colleague" type="email" required maxLength={160} value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Button type="submit" disabled={waiting}>{t("res.invite")}</Button>
        </form>
      </CardContent>
    </Card>
  );
}

export default function SettingsPage() {
  const { t, state, send, busy, session } = useApp();
  const [form, setForm] = useState(state.settings);
  const [fee, setFee] = useState(state.settings.lateFeeCents ? fromCents(state.settings.lateFeeCents) : "");
  const fields = [["orgName", "set.org"], ["email", "common.email"], ["phone", "common.phone"], ["address", "common.address"]] as const;
  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title={t("set.title")} subtitle={t("set.subtitle")} />
      <Card><CardContent>
        <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await send({ type: "settings.save", settings: { ...form, lateFeeCents: fee.trim() ? toCents(fee) : 0 } })) toast.success(t("common.saved")); }}>
          {fields.map(([k, label]) => <Field key={k} id={k} label={t(label)}><Input id={k} required maxLength={160} type={k === "email" ? "email" : "text"} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /></Field>)}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="emergencyPhone" label={`${t("set.emergencyPhone")} (${t("common.optional")})`} help={t("set.emergencyPhoneHelp")}><Input id="emergencyPhone" type="tel" maxLength={40} value={form.emergencyPhone ?? ""} onChange={(e) => setForm({ ...form, emergencyPhone: e.target.value })} /></Field>
            <Field id="backupEmail" label={`${t("set.backupEmail")} (${t("common.optional")})`} help={t("set.backupEmailHelp")}><Input id="backupEmail" type="email" maxLength={120} value={form.backupEmail ?? ""} onChange={(e) => setForm({ ...form, backupEmail: e.target.value })} /></Field>
          </div>
          <Field id="iban" label={`IBAN (${t("common.optional")})`} help={t("set.ibanHelp")}><Input id="iban" maxLength={42} value={form.iban ?? ""} onChange={(e) => setForm({ ...form, iban: e.target.value })} /></Field>
          <Field id="zone" label={t("set.zone")} help={t("set.zoneHelp")}><Input id="zone" list="zones" required maxLength={60} autoComplete="off" value={form.timeZone ?? DEFAULT_ZONE} onChange={(e) => setForm({ ...form, timeZone: e.target.value })} /><datalist id="zones">{Intl.supportedValuesOf("timeZone").map((z) => <option key={z} value={z} />)}</datalist></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="fee" label={`${t("set.fee")} (${t("common.optional")})`} help={t("set.feeHelp")}><Input id="fee" inputMode="decimal" pattern="[0-9.,]+" value={fee} onChange={(e) => setFee(e.target.value)} /></Field>
            <Field id="feeDays" label={t("set.feeDays")}><Input id="feeDays" type="number" min={1} max={90} required value={form.lateFeeDays ?? 14} onChange={(e) => setForm({ ...form, lateFeeDays: Number(e.target.value) })} /></Field>
          </div>
          <Button type="submit" disabled={busy}>{t("common.save")}</Button>
        </form>
      </CardContent></Card>
      {session?.mode === "live" && <Team />}
      {session?.mode === "live" && <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><CreditCard className="h-5 w-5" />{t("payo.settings")}</CardTitle></CardHeader>
        <CardContent><p>{t(session.payments ? "payo.on" : "payo.off")}</p></CardContent>
      </Card>}
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Bot className="h-5 w-5" />{t("set.ai")}</CardTitle></CardHeader>
        <CardContent className="space-y-2"><p>{session?.model ? t("set.aiLive", { model: session.model }) : t("set.aiScripted")}</p><p className="text-sm text-muted-foreground">{t("set.aiRules")}</p></CardContent>
      </Card>
    </div>
  );
}
