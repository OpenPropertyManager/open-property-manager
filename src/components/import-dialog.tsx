"use client";

import { FileSpreadsheet } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/client/app";
import { Field, Tag } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { COLUMNS, OPTIONAL, previewImport, SAMPLE_CSV } from "@/core/csv";

export function ImportDialog({ onClose }: { onClose: () => void }) {
  const { t, say, state, send, busy } = useApp();
  const [text, setText] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const preview = text.trim() ? previewImport(text, state) : null;
  const good = preview?.rows.filter((r) => !r.problem) ?? [];

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader><DialogTitle>{t("imp.title")}</DialogTitle><DialogDescription>{t("imp.text")}</DialogDescription></DialogHeader>
        <div className="flex flex-wrap gap-2">
          <input ref={file} type="file" accept=".csv,text/csv" className="hidden" tabIndex={-1} onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f && f.size < 2_000_000) setText(await f.text()); else if (f) toast.error(t("error.import")); }} />
          <Button variant="outline" onClick={() => file.current?.click()}><FileSpreadsheet />{t("imp.file")}</Button>
          <Button variant="outline" onClick={() => setText(SAMPLE_CSV)}>{t("imp.sample")}</Button>
        </div>
        <Field id="csv" label={t("imp.content")} help={`${t("imp.columns", { columns: COLUMNS.join(", ") })} ${t("imp.optional", { columns: OPTIONAL.join(", ") })}`}>
          <Textarea id="csv" rows={5} value={text} onChange={(e) => setText(e.target.value)} className="max-h-48 font-mono text-xs max-lg:text-base" />
        </Field>
        {preview?.error && <p role="alert" className="text-sm text-destructive">{say(preview.error)}</p>}
        {preview && preview.rows.length > 0 && (
          <div className="min-w-0 space-y-2">
            <p className="text-sm font-medium" role="status">{t("imp.summary", { ok: good.length, bad: preview.rows.length - good.length })}</p>
            <div className="max-h-56 overflow-auto rounded-lg border max-sm:max-h-none max-sm:px-3">
              <Table className="stack">
                <TableHeader><TableRow><TableHead>{t("common.name")}</TableHead><TableHead>{t("common.address")}</TableHead><TableHead>{t("imp.result")}</TableHead></TableRow></TableHeader>
                <TableBody>{preview.rows.map(({ row, problem }, i) => <TableRow key={i}><TableCell>{row.name}<span className="block text-xs text-muted-foreground">{row.email}</span></TableCell><TableCell>{row.street} {row.number}</TableCell><TableCell><Tag tone={problem ? "red" : "green"}>{problem ? say(problem) : t("imp.ready")}</Tag></TableCell></TableRow>)}</TableBody>
              </Table>
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t("common.cancel")}</Button>
          <Button disabled={busy || !good.length} onClick={async () => { if (await send({ type: "residents.import", rows: good.map((r) => r.row) })) { toast.success(t("imp.done", { n: good.length })); onClose(); } }}>{t("imp.confirm", { n: good.length })}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
