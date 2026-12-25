"use client";

import { Bot, UserPlus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/client/app";
import { AppError, call } from "@/client/backends";
import { Field, PageHeader } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

/** Someone from the office gets the same rights as you. */
function InviteColleague() {
  const { t } = useApp();
  const [email, setEmail] = useState("");
  const [waiting, setWaiting] = useState(false);
  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2"><UserPlus className="h-5 w-5" />{t("set.colleague")}</CardTitle></CardHeader>
      <CardContent>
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
            } catch (err) {
              toast.error(t(err instanceof AppError ? err.key : "error.unknown"));
            }
            setWaiting(false);
          }}
        >
          <Field id="colleague" label={t("common.email")} help={t("set.colleagueText")}><Input id="colleague" type="email" required maxLength={160} value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Button type="submit" disabled={waiting}>{t("res.invite")}</Button>
        </form>
      </CardContent>
    </Card>
  );
}

export default function SettingsPage() {
  const { t, state, send, busy, session } = useApp();
  const [form, setForm] = useState(state.settings);
  const fields = [["orgName", "set.org"], ["email", "common.email"], ["phone", "common.phone"], ["address", "common.address"]] as const;
  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title={t("set.title")} subtitle={t("set.subtitle")} />
      <Card><CardContent>
        <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await send({ type: "settings.save", settings: form })) toast.success(t("common.saved")); }}>
          {fields.map(([k, label]) => <Field key={k} id={k} label={t(label)}><Input id={k} required maxLength={160} type={k === "email" ? "email" : "text"} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /></Field>)}
          <Field id="iban" label={`IBAN (${t("common.optional")})`} help={t("set.ibanHelp")}><Input id="iban" maxLength={42} value={form.iban ?? ""} onChange={(e) => setForm({ ...form, iban: e.target.value })} /></Field>
          <Button type="submit" disabled={busy}>{t("common.save")}</Button>
        </form>
      </CardContent></Card>
      {session?.mode === "live" && <InviteColleague />}
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Bot className="h-5 w-5" />{t("set.ai")}</CardTitle></CardHeader>
        <CardContent className="space-y-2"><p>{session?.model ? t("set.aiLive", { model: session.model }) : t("set.aiScripted")}</p><p className="text-sm text-muted-foreground">{t("set.aiRules")}</p></CardContent>
      </Card>
    </div>
  );
}
