"use client";

import { ChevronRight, FilePlus2, FileText, Pencil, Plus, RotateCcw, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/client/app";
import { Check, Choice, Empty, Field, PageHeader, SearchInput, Tag, useMore } from "@/components/bits";
import { DOC_KINDS, DocumentDialog } from "@/components/document-dialog";
import { FormDialog } from "@/components/form-dialog";
import { DocTags, useAbout } from "@/components/papers";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { FIELDS, isBuiltIn, templatesOf } from "@/core/papers";
import type { DocKind, Template } from "@/core/types";
import { documentPath } from "@/lib/paths";

function TemplateDialog({ template, onClose }: { template?: Template; onClose: () => void }) {
  const { t, say, send } = useApp();
  const [sign, setSign] = useState(template?.sign ?? false);
  return (
    <FormDialog
      wide title={t(template ? "tplp.edit" : "tplp.new")} text={template && typeof template.body !== "string" ? t("tplp.translated") : undefined} onClose={onClose}
      onSave={async (v) => {
        const saved = await send({ type: "template.save", template: { id: template?.id, name: v("name"), kind: v("kind") as DocKind, body: v("body"), sign } });
        if (saved) toast.success(t("common.saved"));
        return saved;
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="name" label={t("doc.name")}><Input id="name" name="name" required maxLength={80} defaultValue={say(template?.name)} /></Field>
        <Field id="kind" label={t("doc.kind")}><Choice id="kind" initial={template?.kind ?? "letter"} options={DOC_KINDS.map((k) => [k, t(`docKind.${k}`)])} /></Field>
      </div>
      <Field id="body" label={t("doc.text")} help={t("tplp.heading")}><Textarea id="body" name="body" required rows={12} maxLength={20_000} defaultValue={say(template?.body)} className="max-h-[50dvh]" /></Field>
      <div className="text-xs text-muted-foreground"><p>{t("tplp.fields")}</p><p className="mt-1 flex flex-wrap gap-x-2 gap-y-1 font-mono">{FIELDS.map((f) => <span key={f}>{`{{${f}}}`}</span>)}</p></div>
      <Check checked={sign} onChange={setSign}>{t("doc.sign")}</Check>
    </FormDialog>
  );
}

export default function DocumentsAdminPage() {
  const { t, say, state, send, busy, date } = useApp();
  const about = useAbout();
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("all");
  const [dialog, setDialog] = useState<"file" | "text">();
  const [editing, setEditing] = useState<Template | "new">();
  const list = state.documents.filter((d) => (kind === "all" || d.kind === kind) && `${say(d.name)} ${about(d)}`.toLowerCase().includes(query.trim().toLowerCase())).sort((a, b) => b.at.localeCompare(a.at));
  const { shown, more } = useMore(list);
  const templates = templatesOf(state);
  return (
    <div className="space-y-6">
      <PageHeader title={t("doc.title")} subtitle={t("doc.subtitle")}><Button variant="outline" onClick={() => setDialog("file")}><Upload />{t("doc.upload")}</Button><Button onClick={() => setDialog("text")}><FilePlus2 />{t("doc.make")}</Button></PageHeader>
      <Tabs defaultValue="documents">
        <TabsList><TabsTrigger value="documents">{t("doc.title")} ({state.documents.length})</TabsTrigger><TabsTrigger value="templates">{t("tplp.title")} ({templates.length})</TabsTrigger></TabsList>
        <TabsContent value="documents" className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center gap-3"><SearchInput value={query} onChange={setQuery} label={t("doc.search")} /><div className="w-44 max-sm:w-32"><Choice id="kind" label={t("doc.kind")} value={kind} onChange={setKind} options={[["all", t("phase.all")], ...DOC_KINDS.map((k) => [k, t(`docKind.${k}`)] as const)]} /></div></div>
          <Card className="py-2"><CardContent className="px-3 md:px-6">
            {list.length === 0 ? <Empty>{t(state.documents.length ? "common.noResults" : "doc.empty")}</Empty> : (
              <ul className="divide-y">{shown.map((d) => (
                <li key={d.id}><Link href={documentPath("manager", d.id)} className="flex min-h-14 items-center gap-3 py-3 outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring">
                  <FileText aria-hidden className="size-5 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1"><span className="block font-medium break-words">{say(d.name)}</span><span className="block text-sm text-muted-foreground">{[about(d), date(d.at)].filter(Boolean).join(" · ")}</span><span className="mt-1.5 flex flex-wrap gap-1.5"><DocTags doc={d} /></span></span>
                  <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                </Link></li>
              ))}</ul>
            )}
            {more}
          </CardContent></Card>
        </TabsContent>
        <TabsContent value="templates" className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3"><p className="max-w-xl text-sm text-muted-foreground">{t("doc.legal")}</p><Button variant="outline" onClick={() => setEditing("new")}><Plus />{t("tplp.new")}</Button></div>
          <Card className="py-2"><CardContent className="px-3 md:px-6"><ul className="divide-y">{templates.map((x) => {
            const own = state.templates.some((s) => s.id === x.id);
            const builtIn = isBuiltIn(x.id);
            return (
              <li key={x.id} className="flex flex-wrap items-center gap-3 py-3">
                <span className="min-w-0 flex-1"><span className="block font-medium">{say(x.name)}</span><span className="mt-1 flex flex-wrap gap-1.5"><Tag tone="gray">{t(`docKind.${x.kind}`)}</Tag>{builtIn && <Tag tone={own ? "blue" : "gray"}>{t(own ? "tplp.changed" : "tplp.example")}</Tag>}</span></span>
                <Button size="sm" variant="outline" aria-label={`${t("common.edit")}: ${say(x.name)}`} onClick={() => setEditing(x)}><Pencil />{t("common.edit")}</Button>
                {own && <Button size="icon" variant="ghost" disabled={busy} aria-label={`${t(builtIn ? "tplp.reset" : "common.remove")}: ${say(x.name)}`} onClick={() => send({ type: "template.remove", templateId: x.id })}>{builtIn ? <RotateCcw /> : <Trash2 />}</Button>}
              </li>
            );
          })}</ul></CardContent></Card>
        </TabsContent>
      </Tabs>
      {dialog && <DocumentDialog mode={dialog} onClose={() => setDialog(undefined)} />}
      {editing && <TemplateDialog template={editing === "new" ? undefined : editing} onClose={() => setEditing(undefined)} />}
    </div>
  );
}
