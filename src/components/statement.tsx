"use client";

import { ArrowLeft, Printer } from "lucide-react";
import Link from "next/link";
import { useApp } from "@/client/app";
import { Empty } from "@/components/bits";
import { PdfButton } from "@/components/papers";
import { RecordPage } from "@/components/record-page";
import { Button } from "@/components/ui/button";
import { statementTotal, sumOf } from "@/core/owners";
import { addressOf } from "@/core/text";
import type { StatementLine } from "@/core/types";
import { HOME_OF, PATHS } from "@/lib/paths";

/** The lines of a statement, also used to check it before publishing. */
export function StatementLines({ lines }: { lines: StatementLine[] }) {
  const { t, say, money, date, state } = useApp();
  const group = (title: string, part: StatementLine[], sum: number) => part.length > 0 && (
    <tbody>
      <tr><th scope="rowgroup" className="pt-5 pb-1 text-left font-semibold">{title}</th><td className="pt-5 pb-1 text-right font-semibold tabular-nums">{money(sum)}</td></tr>
      {part.map((l) => {
        const home = state.homes.find((h) => h.id === l.homeId);
        return (
          <tr key={l.ref} className="border-t align-top"><td className="py-1.5 pr-4">{say(l.label)}<span className="block text-muted-foreground">{[l.on && date(l.on), home && addressOf(home)].filter(Boolean).join(" · ")}</span></td><td className="py-1.5 text-right tabular-nums">{money(l.cents)}</td></tr>
        );
      })}
    </tbody>
  );
  const total = statementTotal({ lines });
  return (
    <table className="w-full text-sm">
      {group(t("stmt.received"), lines.filter((l) => l.kind === "rent" || l.kind === "correction"), sumOf({ lines }, "rent", "correction"))}
      {group(t("stmt.costs"), lines.filter((l) => l.kind === "cost"), sumOf({ lines }, "cost"))}
      <tbody>
        {lines.filter((l) => l.kind === "fee").map((l) => <tr key={l.ref}><th scope="row" className="pt-5 text-left font-semibold">{say(l.label)}</th><td className="pt-5 text-right font-semibold tabular-nums">{money(l.cents)}</td></tr>)}
        <tr className="border-t-2 text-base"><th scope="row" className="pt-3 text-left font-bold">{t(total < 0 ? "stmt.owes" : "stmt.total")}</th><td className="pt-3 text-right font-bold tabular-nums">{money(Math.abs(total))}</td></tr>
      </tbody>
    </table>
  );
}

function Statement({ id }: { id: string }) {
  const { t, state, actor, month, date, lang } = useApp();
  const s = state.statements.find((x) => x.id === id);
  if (!s) return <Empty>{t("error.notFound")}</Empty>;
  const { settings } = state;
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 sheet">
      <div className="flex flex-wrap justify-between gap-2 print:hidden">
        <Button asChild variant="ghost" size="sm" className="-ml-2 lg:hidden"><Link href={actor.role === "owner" ? HOME_OF.owner : PATHS.admin.owners}><ArrowLeft />{t("stmt.back")}</Link></Button>
        <div className="flex gap-2"><PdfButton name={`${t("stmt.one", { month: month(s.month) })} ${s.id}`} make={(m) => m.statementPdf(state, s, lang)} /><Button variant="outline" size="icon" aria-label={t("stmt.print")} onClick={() => window.print()}><Printer /></Button></div>
      </div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><h1 className="text-2xl font-bold tracking-tight">{t("stmt.one", { month: month(s.month) })}</h1><p className="text-muted-foreground">{state.owners.find((o) => o.id === s.ownerId)?.name} · {s.id} · {t("stmt.at", { date: date(s.at) })}</p></div>
        <address className="text-sm text-muted-foreground not-italic"><span className="font-medium text-foreground">{settings.orgName}</span><br />{settings.address}<br />{settings.email}</address>
      </div>
      <StatementLines lines={s.lines} />
    </div>
  );
}

export const StatementPage = () => <RecordPage>{(id) => <Statement id={id} />}</RecordPage>;
