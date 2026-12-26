"use client";

import { Info, ShieldCheck } from "lucide-react";
import { useApp } from "@/client/app";
import { PageHeader, Tag, type Tone } from "@/components/bits";
import { RIGHTS, ROLES, type Level } from "@/components/rights";
import { Team } from "@/components/team";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const TONE: Record<Level, Tone> = { all: "green", own: "blue", view: "yellow", none: "gray" };

export default function TeamPage() {
  const { t, session } = useApp();
  return (
    <div className="space-y-6">
      <PageHeader title={t("team.page")} subtitle={t("team.pageText")} />
      {session?.mode === "live" ? <Team /> : <p className="flex items-start gap-3 rounded-xl border bg-accent p-4 text-sm text-accent-foreground"><Info aria-hidden className="mt-0.5 size-4 shrink-0" />{t("team.demo")}</p>}
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><ShieldCheck aria-hidden className="size-5" />{t("perm.title")}</CardTitle><CardDescription>{t("perm.text")}</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <Table className="stack">
            <TableHeader><TableRow><TableHead>{t("perm.area")}</TableHead>{ROLES.map((r) => <TableHead key={r}>{t(`role.${r}`)}</TableHead>)}</TableRow></TableHeader>
            <TableBody>{RIGHTS.map(([area, levels]) => <TableRow key={area}><TableCell className="font-medium">{t(`perm.${area}`)}</TableCell>{levels.map((l, i) => <TableCell key={ROLES[i]} className="max-sm:w-[calc(50%-0.5rem)]"><span aria-hidden className="mb-1 block text-xs text-muted-foreground sm:hidden">{t(`role.${ROLES[i]}`)}</span><Tag tone={TONE[l]}>{t(`perm.${l}`)}</Tag></TableCell>)}</TableRow>)}</TableBody>
          </Table>
          <p className="text-sm text-muted-foreground">{t("perm.note")}</p>
        </CardContent>
      </Card>
    </div>
  );
}
