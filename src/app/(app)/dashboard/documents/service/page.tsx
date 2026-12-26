"use client";

import { ArrowLeft, Printer } from "lucide-react";
import Link from "next/link";
import { useApp } from "@/client/app";
import { RecordPage } from "@/components/record-page";
import { SettlementView } from "@/components/service-costs";
import { Button } from "@/components/ui/button";
import { PATHS } from "@/lib/paths";

export default function ServicePage() {
  const { t } = useApp();
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <div className="flex justify-between gap-2 print:hidden"><Button asChild variant="ghost" size="sm" className="-ml-2"><Link href={PATHS.documents}><ArrowLeft />{t("doc.back")}</Link></Button><Button variant="outline" size="icon" aria-label={t("stmt.print")} onClick={() => window.print()}><Printer /></Button></div>
      <RecordPage>{(id) => <SettlementView id={id} />}</RecordPage>
    </div>
  );
}
