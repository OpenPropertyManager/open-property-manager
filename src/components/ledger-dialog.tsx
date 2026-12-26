"use client";

import { Download } from "lucide-react";
import { useState } from "react";
import { useApp } from "@/client/app";
import { Field } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ledger, ledgerCsv } from "@/core/ledger";

export function LedgerDialog({ onClose }: { onClose: () => void }) {
  const { t, say, state, today, lang } = useApp();
  const [from, setFrom] = useState(`${today.slice(0, 4)}-01-01`);
  const [to, setTo] = useState(today);
  const lines = from && to ? ledger(state, from, to) : [];
  const download = () => {
    const url = URL.createObjectURL(new Blob([ledgerCsv(state, lines, say, lang !== "en")], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `ledger-${from}-${to}.csv` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    onClose();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{t("ledger.open")}</DialogTitle><DialogDescription>{t("ledger.text")}</DialogDescription></DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="from" label={t("ledger.from")}><Input id="from" type="date" max={to} value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
          <Field id="to" label={t("ledger.to")}><Input id="to" type="date" min={from} value={to} onChange={(e) => setTo(e.target.value)} /></Field>
        </div>
        <p className="text-sm text-muted-foreground" role="status">{t("ledger.lines", { n: lines.length })}</p>
        <DialogFooter><Button variant="outline" onClick={onClose}>{t("common.cancel")}</Button><Button disabled={!lines.length} onClick={download}><Download />{t("ledger.download")}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
