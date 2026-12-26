"use client";

import { MessageSquare, ShieldCheck, UserCheck } from "lucide-react";
import { useApp } from "@/client/app";
import { PageHeader } from "@/components/bits";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function AboutPage() {
  const { t } = useApp();
  const parts = [{ icon: MessageSquare, title: t("about.1t"), text: t("about.1") }, { icon: ShieldCheck, title: t("about.2t"), text: t("about.2") }, { icon: UserCheck, title: t("about.3t"), text: t("about.3") }];
  return (
    <div className="space-y-6">
      <PageHeader title={t("about.title")} />
      <p className="max-w-2xl text-lg text-muted-foreground">{t("about.text")}</p>
      <h2 className="text-xl font-semibold">{t("about.how")}</h2>
      <div className="grid grid-cols-2 gap-4 max-md:gap-2 @3xl/main:grid-cols-3 @max-3xl/main:[&>*:nth-child(3)]:col-span-2">
        {parts.map(({ icon: Icon, title, text }) => <Card key={title} className="gap-3"><CardHeader><Icon className="mb-2 text-primary" /><CardTitle>{title}</CardTitle></CardHeader><CardContent className="text-muted-foreground">{text}</CardContent></Card>)}
      </div>
    </div>
  );
}
