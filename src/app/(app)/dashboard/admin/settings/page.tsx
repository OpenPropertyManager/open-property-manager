"use client";

import { Building, Globe, Siren, Wallet, type LucideIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useApp } from "@/client/app";
import { fromCents, toCents } from "@/client/money";
import { Field, PageHeader } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DEFAULT_ZONE } from "@/core/time";
import type { Key } from "@/i18n/catalog";

const TABS = [["org", Building], ["urgent", Siren], ["pay", Wallet], ["region", Globe]] as const satisfies readonly [string, LucideIcon][];

export default function SettingsPage() {
  const { t, state, send, busy } = useApp();
  const feeOf = () => (state.settings.lateFeeCents ? fromCents(state.settings.lateFeeCents) : "");
  const [form, setForm] = useState(state.settings);
  const [fee, setFee] = useState(feeOf);
  const optional = (key: Key) => `${t(key)} (${t("common.optional")})`;
  const panel = (id: (typeof TABS)[number][0], fields: ReactNode) => (
    <TabsContent key={id} value={id} className="space-y-5">
      <p className="text-sm text-muted-foreground">{t(`gen.${id}Text`)}</p>
      <div className="grid gap-x-6 gap-y-5 @3xl/main:grid-cols-2">{fields}</div>
    </TabsContent>
  );
  const save = async () => { if (await send({ type: "settings.save", settings: { ...form, lateFeeCents: fee.trim() ? toCents(fee) : 0 } })) toast.success(t("common.saved")); };
  return (
    <div className="space-y-6">
      <PageHeader title={t("gen.title")} subtitle={t("gen.subtitle")} />
      <form onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <Tabs defaultValue="org">
          <Card className="gap-6 pt-0 max-md:pt-0">
            <TabsList line className="border-b px-5 max-md:px-4">{TABS.map(([id, Icon]) => <TabsTrigger line key={id} value={id}><Icon aria-hidden />{t(`gen.${id}`)}</TabsTrigger>)}</TabsList>
            <CardContent>
              {panel("org", ([["orgName", "set.org"], ["email", "common.email"], ["phone", "common.phone"], ["address", "common.address"]] as const).map(([k, label]) => <Field key={k} id={k} label={t(label)}><Input id={k} required maxLength={160} type={k === "email" ? "email" : "text"} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /></Field>))}
              {panel("urgent", <>
                <Field id="emergencyPhone" label={optional("set.emergencyPhone")} help={t("set.emergencyPhoneHelp")}><Input id="emergencyPhone" type="tel" maxLength={40} value={form.emergencyPhone ?? ""} onChange={(e) => setForm({ ...form, emergencyPhone: e.target.value })} /></Field>
                <Field id="backupEmail" label={optional("set.backupEmail")} help={t("set.backupEmailHelp")}><Input id="backupEmail" type="email" maxLength={120} value={form.backupEmail ?? ""} onChange={(e) => setForm({ ...form, backupEmail: e.target.value })} /></Field>
              </>)}
              {panel("pay", <>
                <div className="@3xl/main:col-span-2"><Field id="iban" label={`IBAN (${t("common.optional")})`} help={t("set.ibanHelp")}><Input id="iban" maxLength={42} value={form.iban ?? ""} onChange={(e) => setForm({ ...form, iban: e.target.value })} /></Field></div>
                <Field id="fee" label={optional("set.fee")} help={t("set.feeHelp")}><Input id="fee" inputMode="decimal" pattern="[0-9.,]+" value={fee} onChange={(e) => setFee(e.target.value)} /></Field>
                <Field id="feeDays" label={t("set.feeDays")}><Input id="feeDays" type="number" min={1} max={90} required value={form.lateFeeDays ?? 14} onChange={(e) => setForm({ ...form, lateFeeDays: Number(e.target.value) })} /></Field>
              </>)}
              {panel("region", <Field id="zone" label={t("set.zone")} help={t("set.zoneHelp")}><Input id="zone" list="zones" required maxLength={60} autoComplete="off" value={form.timeZone ?? DEFAULT_ZONE} onChange={(e) => setForm({ ...form, timeZone: e.target.value })} /><datalist id="zones">{Intl.supportedValuesOf("timeZone").map((z) => <option key={z} value={z} />)}</datalist></Field>)}
            </CardContent>
            <CardFooter className="flex-wrap gap-2 border-t px-5 pt-5 max-md:px-4">
              <Button type="submit" disabled={busy}>{t("gen.save")}</Button>
              <Button type="button" variant="outline" onClick={() => { setForm(state.settings); setFee(feeOf()); }}>{t("gen.undo")}</Button>
            </CardFooter>
          </Card>
        </Tabs>
      </form>
    </div>
  );
}
