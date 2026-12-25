"use client";

import { useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/client/app";
import { Info, PageHeader } from "@/components/bits";
import { PersonFields, type Person } from "@/components/person-fields";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { addressOf } from "@/core/text";

export default function ProfilePage() {
  const { t, state, date, send, setLang, busy } = useApp();
  const me = state.residents[0];
  const home = state.homes[0];
  const [person, setPerson] = useState<Person>({ phone: me.phone, lang: me.lang, contactBy: me.contactBy });
  return (
    <div className="space-y-6">
      <PageHeader title={t("profile.title")} subtitle={t("profile.subtitle")} />
      <Card>
        <CardHeader><CardTitle>{me.name}</CardTitle><CardDescription>{t("profile.fixed")}</CardDescription></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <Info label={t("common.email")}>{me.email}</Info>
          <Info label={t("common.address")}>{home && `${addressOf(home)}, ${home.postalCode} ${home.city}`}</Info>
          <Info label={t("res.lease")}>{date(me.leaseStart)}</Info>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>{t("profile.details")}</CardTitle></CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await send({ type: "profile.save", ...person })) { setLang(person.lang); toast.success(t("common.saved")); } }}>
            <PersonFields value={person} onChange={setPerson} />
            <Button type="submit" disabled={busy}>{t("common.save")}</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
