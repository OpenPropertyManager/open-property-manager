"use client";

import { ChevronRight, ClipboardCheck, FileText, PenLine, ReceiptText, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { useApp } from "@/client/app";
import { Empty, PageHeader, Tag } from "@/components/bits";
import { DocTags } from "@/components/papers";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { differenceOf, mustSign } from "@/core/papers";
import { documentPath, inspectionPath, servicePath } from "@/lib/paths";
import { cn } from "@/lib/utils";

function Row({ href, icon: Icon, title, sub, children }: { href: string; icon: LucideIcon; title: string; sub: string; children?: ReactNode }) {
  return (
    <li><Link href={href} className="flex min-h-14 items-center gap-3 py-3 outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring">
      <Icon aria-hidden className="size-5 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1"><span className="block font-medium break-words">{title}</span><span className="block text-sm text-muted-foreground">{sub}</span>{children && <span className="mt-1.5 flex flex-wrap gap-1.5">{children}</span>}</span>
      <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
    </Link></li>
  );
}
const Group = ({ title, strong, children }: { title: string; strong?: boolean; children: ReactNode }) => (
  <Card className={cn("gap-1 py-4", strong && "border-2 border-primary")}><CardHeader className="px-4 md:px-6"><CardTitle><h2>{title}</h2></CardTitle></CardHeader><CardContent className="px-4 md:px-6"><ul className="divide-y">{children}</ul></CardContent></Card>
);

export default function MyDocumentsPage() {
  const { t, say, state, actor, date, money } = useApp();
  const inspections = state.inspections.map((i) => ({ ...i, title: t("insp.report", { kind: t(`inspKind.${i.kind}`), address: state.homes.find((h) => h.id === i.homeId)?.street ?? "" }), open: i.renterIds.includes(actor.id) && !i.signatures.some((s) => s.residentId === actor.id) }));
  const docs = [...state.documents].sort((a, b) => b.at.localeCompare(a.at));
  const todoDocs = docs.filter((d) => mustSign(d, actor.id));
  const todoInspections = inspections.filter((i) => i.open);
  const nothing = !docs.length && !inspections.length && !state.settlements.length;
  return (
    <div className="space-y-6">
      <PageHeader title={t("doc.title")} subtitle={t("doc.mySubtitle")} />
      {nothing && <Empty>{t("doc.empty")}</Empty>}
      {todoDocs.length + todoInspections.length > 0 && (
        <Group title={t("sign.todo")} strong>
          {todoDocs.map((d) => <Row key={d.id} href={documentPath("tenant", d.id)} icon={PenLine} title={say(d.name)} sub={date(d.at)} />)}
          {todoInspections.map((i) => <Row key={i.id} href={inspectionPath("tenant", i.id)} icon={PenLine} title={i.title} sub={date(i.on)} />)}
        </Group>
      )}
      {docs.length > todoDocs.length && <Group title={t("doc.title")}>{docs.filter((d) => !todoDocs.includes(d)).map((d) => <Row key={d.id} href={documentPath("tenant", d.id)} icon={FileText} title={say(d.name)} sub={date(d.at)}><DocTags doc={d} /></Row>)}</Group>}
      {inspections.length > todoInspections.length && <Group title={t("insp.title")}>{inspections.filter((i) => !i.open).map((i) => <Row key={i.id} href={inspectionPath("tenant", i.id)} icon={ClipboardCheck} title={i.title} sub={date(i.on)}><Tag tone="green">{t("docState.signed")}</Tag></Row>)}</Group>}
      {state.settlements.length > 0 && <Group title={t("svc.title")}>{state.settlements.map((s) => { const d = differenceOf(s); return <Row key={s.id} href={servicePath(s.id)} icon={ReceiptText} title={t("svc.one", { year: String(s.year) })} sub={d > 0 ? t("svc.pays", { amount: money(d) }) : d < 0 ? t("svc.gets", { amount: money(-d) }) : t("svc.even")} />; })}</Group>}
    </div>
  );
}
