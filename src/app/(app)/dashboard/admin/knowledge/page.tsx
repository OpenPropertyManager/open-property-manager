"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/client/app";
import { Empty, Field, PageHeader, SearchInput } from "@/components/bits";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import type { Entry } from "@/core/types";

function EntryDialog({ entry, onClose }: { entry?: Entry; onClose: () => void }) {
  const { t, say, send, busy } = useApp();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const v = (k: string) => String(f.get(k) ?? "");
            if (await send({ type: "entry.save", entry: { id: entry?.id, category: v("category"), question: v("question"), answer: v("answer"), keywords: v("keywords").split(",") } })) { toast.success(t("common.saved")); onClose(); }
          }}
        >
          <DialogHeader><DialogTitle>{t(entry ? "kb.edit" : "kb.add")}</DialogTitle><DialogDescription>{t(typeof entry?.question === "object" ? "kb.oneLanguage" : "kb.subtitle")}</DialogDescription></DialogHeader>
          <Field id="category" label={t("kb.category")}><Input id="category" name="category" required maxLength={40} defaultValue={say(entry?.category)} /></Field>
          <Field id="question" label={t("kb.question")}><Input id="question" name="question" required maxLength={200} defaultValue={say(entry?.question)} /></Field>
          <Field id="answer" label={t("kb.answer")}><Textarea id="answer" name="answer" required rows={5} maxLength={1500} defaultValue={say(entry?.answer)} /></Field>
          <Field id="keywords" label={t("kb.keywords")} help={t("kb.help")}><Input id="keywords" name="keywords" required defaultValue={entry?.keywords.join(", ")} /></Field>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>{t("common.cancel")}</Button><Button type="submit" disabled={busy}>{t("common.save")}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function KnowledgePage() {
  const { t, say, state, send } = useApp();
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Entry | "new">();
  const [removing, setRemoving] = useState<Entry>();
  const list = state.entries.filter((e) => `${say(e.category)} ${say(e.question)} ${say(e.answer)}`.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <div className="space-y-6">
      <PageHeader title={t("kb.title")} subtitle={t("kb.subtitle")}><Button onClick={() => setEditing("new")}><Plus />{t("kb.add")}</Button></PageHeader>
      <Card>
        <CardHeader><SearchInput value={query} onChange={setQuery} label={t("kb.search")} /></CardHeader>
        <CardContent className="px-3 md:px-6">
          {list.length === 0 ? <Empty>{t(query ? "common.noResults" : "faq.empty")}</Empty> : (
            <Table className="stack">
              <TableHeader><TableRow><TableHead className="hidden sm:table-cell">{t("kb.category")}</TableHead><TableHead>{t("kb.question")}</TableHead><TableHead className="hidden xl:table-cell">{t("kb.keywordsShort")}</TableHead><TableHead className="text-right">{t("common.actions")}</TableHead></TableRow></TableHeader>
              <TableBody>
                {list.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell className="hidden sm:table-cell"><Badge variant="secondary">{say(e.category)}</Badge></TableCell>
                    <TableCell className="whitespace-normal"><p className="font-medium">{say(e.question)}</p><p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{say(e.answer)}</p></TableCell>
                    <TableCell className="hidden max-w-56 xl:table-cell"><div className="flex flex-wrap gap-1">{e.keywords.slice(0, 3).map((k) => <Badge key={k} variant="outline">{k}</Badge>)}{e.keywords.length > 3 && <span className="text-xs text-muted-foreground">+{e.keywords.length - 3}</span>}</div></TableCell>
                    <TableCell><div className="flex gap-2 sm:justify-end"><Button size="sm" variant="outline" aria-label={`${t("common.edit")}: ${say(e.question)}`} onClick={() => setEditing(e)}><Pencil /></Button><Button size="sm" variant="outline" aria-label={`${t("common.remove")}: ${say(e.question)}`} onClick={() => setRemoving(e)}><Trash2 className="text-destructive" /></Button></div></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      {editing && <EntryDialog entry={editing === "new" ? undefined : editing} onClose={() => setEditing(undefined)} />}
      <AlertDialog open={Boolean(removing)} onOpenChange={(o) => !o && setRemoving(undefined)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>{t("kb.removeTitle")}</AlertDialogTitle><AlertDialogDescription>{t("kb.removeText")}</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel><AlertDialogAction onClick={() => removing && send({ type: "entry.remove", entryId: removing.id })}>{t("common.remove")}</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
