"use client";

import { ArrowLeft, Pencil, Printer, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useApp } from "@/client/app";
import { Empty } from "@/components/bits";
import { DocumentDialog } from "@/components/document-dialog";
import { ConfirmDialog } from "@/components/form-dialog";
import { DocTags, Paper, PdfButton, SignCard, Signatures, StoredFile, useAbout, useBody } from "@/components/papers";
import { RecordPage } from "@/components/record-page";
import { Button } from "@/components/ui/button";
import { fingerprint, mustSign } from "@/core/papers";
import { PATHS } from "@/lib/paths";

function DocumentView({ id }: { id: string }) {
  const { t, say, state, actor, send, date, lang } = useApp();
  const router = useRouter();
  const about = useAbout();
  const [dialog, setDialog] = useState<"edit" | "remove">();
  const doc = state.documents.find((d) => d.id === id);
  const body = useBody(doc);
  if (!doc) return <Empty>{t("error.notFound")}</Empty>;
  const manager = actor.role === "manager";
  const list = manager ? PATHS.admin.documents : PATHS.documents;
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 sheet">
      <div className="flex flex-wrap justify-between gap-2 print:hidden">
        <Button asChild variant="ghost" size="sm" className="-ml-2 lg:hidden"><Link href={list}><ArrowLeft />{t("doc.back")}</Link></Button>
        <div className="flex flex-wrap gap-2">
          {manager && !doc.signatures?.length && <Button variant="outline" onClick={() => setDialog("edit")}><Pencil />{t("common.edit")}</Button>}
          {body && <PdfButton name={say(doc.name)} make={(m) => m.documentPdf(state, doc, lang)} />}
          {body && <Button variant="outline" size="icon" aria-label={t("stmt.print")} onClick={() => window.print()}><Printer /></Button>}
          {manager && <Button variant="outline" size="icon" aria-label={t("common.remove")} onClick={() => setDialog("remove")}><Trash2 /></Button>}
        </div>
      </div>
      <header>
        <h1 className="text-2xl font-bold tracking-tight">{say(doc.name)}</h1>
        <p className="mb-2 text-muted-foreground">{[about(doc), date(doc.at)].filter(Boolean).join(" · ")}</p>
        <div className="flex flex-wrap gap-2 print:hidden"><DocTags doc={doc} /></div>
      </header>
      {doc.file && <StoredFile file={doc.file} name={say(doc.name)} />}
      {body && <Paper text={body} />}
      {doc.signers && <Signatures signers={doc.signers} signatures={doc.signatures ?? []} />}
      {!manager && mustSign(doc, actor.id) && <SignCard text={t("sign.text")} onSign={(name) => send({ type: "document.sign", documentId: doc.id, name, of: fingerprint(doc) })} />}
      {dialog === "edit" && <DocumentDialog doc={{ ...doc, body: body || undefined }} mode={doc.file ? "file" : "text"} onClose={() => setDialog(undefined)} />}
      {dialog === "remove" && <ConfirmDialog title={t("doc.removeTitle")} text={t("doc.removeText")} confirm={t("common.remove")} onClose={() => setDialog(undefined)} onConfirm={async () => { if (await send({ type: "document.remove", documentId: doc.id })) router.push(list); }} />}
    </div>
  );
}

export const DocumentPage = () => <RecordPage>{(id) => <DocumentView id={id} />}</RecordPage>;
