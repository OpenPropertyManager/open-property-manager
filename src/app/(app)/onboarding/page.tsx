"use client";

import { Building2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/client/app";
import { Info } from "@/components/bits";
import { PersonFields, type Person } from "@/components/person-fields";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { addressOf } from "@/core/text";
import type { Home, Resident } from "@/core/types";
import { PATHS } from "@/lib/paths";

function OnboardingForm({ me, home }: { me: Resident; home: Home }) {
  const { t, state, send, busy, date, setLang } = useApp();
  const router = useRouter();
  const [person, setPerson] = useState<Person>({ phone: me.phone, lang: me.lang, contactBy: me.contactBy });
  return (
    <Card className="w-full max-w-xl">
      <CardHeader><Building2 className="mb-2 size-8 text-primary" /><CardTitle className="text-2xl"><h1>{t("onb.title", { address: addressOf(home) })}</h1></CardTitle><CardDescription>{t("onb.text", { org: state.settings.orgName })}</CardDescription></CardHeader>
      <CardContent className="space-y-6">
        <div className="grid gap-4 rounded-lg bg-background p-4 sm:grid-cols-2">
          <Info label={t("common.name")}>{me.name}</Info><Info label={t("common.email")}>{me.email}</Info>
          <Info label={t("common.address")}>{addressOf(home)}, {home.postalCode} {home.city}</Info><Info label={t("res.lease")}>{date(me.leaseStart)}</Info>
        </div>
        <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await send({ type: "onboarding.complete", ...person })) { setLang(person.lang); toast.success(t("onb.done")); router.push(PATHS.myHome); } }}>
          <PersonFields value={person} onChange={setPerson} />
          <p className="text-sm text-muted-foreground">{t("onb.wrong", { email: state.settings.email })}</p>
          <Button type="submit" className="w-full" disabled={busy}>{t("onb.finish")}</Button>
        </form>
      </CardContent>
    </Card>
  );
}

export default function OnboardingPage() {
  const { ready, state, actor, t } = useApp();
  const me = actor.role === "tenant" ? state.residents[0] : undefined;
  const home = state.homes[0];
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      {!ready ? <p role="status">{t("common.loading")}</p> : me?.status === "invited" && home ? <OnboardingForm me={me} home={home} /> : <div className="text-center"><p>{t("onb.none")}</p><Button asChild className="mt-4"><Link href="/dashboard">{t("notfound.go")}</Link></Button></div>}
    </main>
  );
}
