"use client";

import { Bot, CreditCard, Database, ExternalLink, Mail, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useApp } from "@/client/app";
import { PageHeader, Tag } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { REPO } from "@/lib/paths";

export default function IntegrationsPage() {
  const { t, session } = useApp();
  const live = session?.mode === "live" ? session : null;
  const card = (title: string, Icon: LucideIcon, tint: string, on: boolean, text: ReactNode) => (
    <Card key={title}>
      <CardHeader className="flex items-center gap-3"><span className={`tile ${tint}`}><Icon aria-hidden className="size-4.5 text-current!" /></span><CardTitle className="flex-1">{title}</CardTitle><Tag tone={on ? "green" : "gray"}>{t(on ? "int.on" : "int.off")}</Tag></CardHeader>
      <CardContent className="flex-1 space-y-2 text-sm text-muted-foreground">{text}</CardContent>
      <CardFooter><Button asChild variant="outline" size="sm"><a href={`${REPO}/blob/main/docs/install.md`} target="_blank" rel="noreferrer">{t("int.docs")}<ExternalLink aria-hidden /></a></Button></CardFooter>
    </Card>
  );
  return (
    <div className="space-y-6">
      <PageHeader title={t("int.title")} subtitle={t("int.subtitle")} />
      <div className="grid gap-5 @3xl/main:grid-cols-2">
        {card(t("set.ai"), Bot, "tint-purple", Boolean(session?.model), <><p>{session?.model ? t("set.aiLive", { model: session.model }) : t("set.aiScripted")}</p><p>{t("set.aiRules")}</p></>)}
        {card(t("payo.settings"), CreditCard, "tint-green", Boolean(live?.payments), <p>{t(live?.payments ? "payo.on" : "payo.off")}</p>)}
        {card(t("int.mail"), Mail, "tint-blue", Boolean(live?.mail), <p>{t("int.mailText")}</p>)}
        {card(t("int.db"), Database, "tint-yellow", Boolean(live), <><p>{t("int.dbText")}</p>{!live && <p>{t("int.demoDb")}</p>}</>)}
      </div>
      <p className="text-sm text-muted-foreground">{t("int.server")}</p>
    </div>
  );
}
