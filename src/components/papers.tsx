"use client";

import { CircleCheck, Download, Hourglass } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/client/app";
import { download, useBlobUrl, useFile, useFileUrl } from "@/client/files";
import { Field, Tag, type Tone } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { fillTemplate, signedByAll } from "@/core/papers";
import { addressOf } from "@/core/text";
import { dayOf } from "@/core/time";
import type { Condition, Doc, FileRef, Signature } from "@/core/types";

const PdfView = dynamic(() => import("./pdf-view").then((m) => m.PdfView), { ssr: false });

/** A stored photo or scan. The demo keeps files in the browser, so one can be missing. */
export function StoredImage({ file, alt, className }: { file: FileRef; alt: string; className?: string }) {
  const { t } = useApp();
  const url = useFileUrl(file);
  if (url === undefined) return <Skeleton className={className ?? "h-40 w-full"} />;
  if (url === null) return <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">{t("doc.missing")}</p>;
  // eslint-disable-next-line @next/next/no-img-element -- a file of this page itself
  return <a href={url} target="_blank" rel="noreferrer"><img src={url} alt={alt} className={className ?? "w-full rounded-lg border"} /></a>;
}

/** What is in a file: a photo, or the pages of a PDF. */
export function FileBody({ blob, mime, name }: { blob: Blob | null | undefined; mime: string; name: string }) {
  const { t } = useApp();
  const url = useBlobUrl(mime.startsWith("image/") ? blob : undefined);
  if (blob === null) return <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">{t("doc.missing")}</p>;
  if (!blob || (mime.startsWith("image/") && !url)) return <Skeleton className="h-64 w-full" />;
  if (mime === "application/pdf") return <PdfView blob={blob} />;
  // eslint-disable-next-line @next/next/no-img-element -- a file of this page itself
  return <img src={url!} alt={name} className="w-full rounded-lg border" />;
}

export function StoredFile({ file, name }: { file: FileRef; name: string }) {
  const { t } = useApp();
  const blob = useFile(file);
  return (
    <div className="space-y-4">
      {blob && <Button variant="outline" onClick={() => download(blob, `${name}.${file.mime === "application/pdf" ? "pdf" : file.mime.slice(6)}`)}><Download />{t("file.download")}</Button>}
      <FileBody blob={blob} mime={file.mime} name={name} />
    </div>
  );
}

/** Saves a paper as a real PDF. When a name has letters the fonts can't write, the print dialog of the browser takes over. */
export function PdfButton({ name, make }: { name: string; make: (m: typeof import("@/core/sheet")) => Uint8Array<ArrayBuffer> | null }) {
  const { t } = useApp();
  return (
    <Button variant="outline" onClick={async () => { const bytes = make(await import("@/core/sheet")); if (bytes) download(new Blob([bytes], { type: "application/pdf" }), `${name}.pdf`); else window.print(); }}><Download />{t("pdf.download")}</Button>
  );
}

/** Plain text with ## for a heading. Nothing in it is ever treated as HTML. */
export function Paper({ text }: { text: string }) {
  return (
    <div className="space-y-3 leading-relaxed break-words">
      {text.split(/\n{2,}/).map((block, n) => {
        const [first, ...rest] = block.split("\n");
        const heading = /^##\s+/.test(first);
        const body = heading ? rest.join("\n") : block;
        return <div key={n}>{heading && <h2 className="mt-5 mb-1 font-semibold">{first.replace(/^##\s+/, "")}</h2>}{body && <p className="whitespace-pre-line">{body}</p>}</div>;
      })}
    </div>
  );
}

/** What a document says. The examples in the demo are stored as a template, so they follow the language of the reader. */
export function useBody(doc: Doc | undefined): string {
  const { state, lang } = useApp();
  if (!doc?.body) return "";
  return typeof doc.body === "string" ? doc.body : fillTemplate(state, doc.body, doc.residentId ?? "", lang, dayOf(doc.at, state.settings.timeZone));
}

export function Signatures({ signers, signatures }: { signers: string[]; signatures: (Signature & { remark?: string })[] }) {
  const { t, state, date, time } = useApp();
  const waiting = signers.filter((id) => !signatures.some((s) => s.residentId === id));
  if (!signers.length && !signatures.length) return null;
  return (
    <section aria-label={t("sign.signatures")} className="space-y-2 border-t pt-4">
      <h2 className="font-semibold">{t("sign.signatures")}</h2>
      <ul className="space-y-2 text-sm">
        {signatures.map((s) => <li key={s.residentId}><span className="flex items-start gap-2"><CircleCheck className="mt-0.5 size-4 shrink-0 text-success" />{t("sign.by", { name: s.name, date: `${date(s.at)}, ${time(s.at)}` })}</span>{s.remark && <span className="mt-1 ml-6 block rounded-lg bg-accent p-3 whitespace-pre-line text-accent-foreground">{s.remark}</span>}</li>)}
        {waiting.map((id) => <li key={id} className="flex items-start gap-2 text-muted-foreground"><Hourglass className="mt-0.5 size-4 shrink-0" />{t("sign.waiting", { name: state.residents.find((r) => r.id === id)?.name ?? "" })}</li>)}
      </ul>
    </section>
  );
}

export function SignCard({ text, remark, onSign }: { text: string; remark?: boolean; onSign: (name: string, remark: string) => Promise<unknown> }) {
  const { t, busy } = useApp();
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  return (
    <Card className="border-2 border-primary print:hidden">
      <CardHeader><CardTitle><h2>{t("sign.title")}</h2></CardTitle><CardDescription>{text}</CardDescription></CardHeader>
      <CardContent>
        <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await onSign(name, note)) toast.success(t("sign.done")); }}>
          {remark && <Field id="remark" label={`${t("insp.remark")} (${t("common.optional")})`}><Textarea id="remark" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} /></Field>}
          <Field id="signature" label={t("sign.name")}><Input id="signature" autoComplete="name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Button type="submit" className="max-sm:w-full" disabled={busy || !name.trim()}>{t("sign.button")}</Button>
        </form>
      </CardContent>
    </Card>
  );
}

export function DocTags({ doc }: { doc: Doc }) {
  const { t, date, actor, today } = useApp();
  return (
    <>
      <Tag tone="gray">{t(`docKind.${doc.kind}`)}</Tag>
      {doc.signers && <Tag tone={signedByAll(doc) ? "green" : "yellow"}>{t(signedByAll(doc) ? "docState.signed" : "docState.toSign")}</Tag>}
      {actor.role === "manager" && !doc.signers && <Tag tone={doc.shared ? "blue" : "gray"}>{t(doc.shared ? "docState.shared" : "docState.private")}</Tag>}
      {doc.expires && <Tag tone={doc.expires < today ? "red" : "gray"}>{doc.expires < today ? t("docState.expired") : t("docState.until", { date: date(doc.expires) })}</Tag>}
    </>
  );
}

/** Whose document it is, in words. */
export function useAbout() {
  const { state } = useApp();
  return (doc: Pick<Doc, "residentId" | "homeId">) => {
    const home = state.homes.find((h) => h.id === doc.homeId);
    return [state.residents.find((r) => r.id === doc.residentId)?.name, home && addressOf(home)].filter(Boolean).join(" · ");
  };
}

export const CONDITION_TONE: Record<Condition, Tone> = { good: "green", fair: "yellow", bad: "red" };
