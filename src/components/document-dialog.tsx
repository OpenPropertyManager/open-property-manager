"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/client/app";
import { AppError } from "@/client/backends";
import { useFiles } from "@/client/files";
import { Check, Choice, Field } from "@/components/bits";
import { FormDialog } from "@/components/form-dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FILE_TYPES, fillTemplate, templatesOf } from "@/core/papers";
import { leaseStatus, rentersOf } from "@/core/rent";
import { addressOf } from "@/core/text";
import type { Doc, DocKind, Lang } from "@/core/types";
import { LANGS, say as sayIn } from "@/i18n/catalog";
import { documentPath } from "@/lib/paths";

export const DOC_KINDS: DocKind[] = ["lease", "letter", "certificate", "report", "other"];

/** Uploads a file, or writes a text from a template. Also changes a document that nobody signed yet. */
export function DocumentDialog({ doc, mode, onClose }: { doc?: Doc; mode: "file" | "text"; onClose: () => void }) {
  const { t, say, state, send, lang, today } = useApp();
  const router = useRouter();
  const files = useFiles();
  const renters = state.residents.filter((r) => r.status !== "moved_out" || r.id === doc?.residentId).sort((a, b) => a.name.localeCompare(b.name));
  const homes = [...state.homes].sort((a, b) => addressOf(a).localeCompare(addressOf(b), undefined, { numeric: true }));
  const templates = templatesOf(state);
  const fresh = mode === "text" && !doc;

  /** "r:" and a renter, "h:" and a home, or nothing. A template is about a renter. */
  const [about, setAbout] = useState(doc?.residentId ? `r:${doc.residentId}` : doc?.homeId ? `h:${doc.homeId}` : fresh && renters[0] ? `r:${renters[0].id}` : "");
  const residentId = about.startsWith("r:") ? about.slice(2) : undefined;
  const langOf = (id?: string): Lang => state.residents.find((r) => r.id === id)?.lang ?? lang;
  const [template, setTemplate] = useState(templates[0].id);
  const [written, setWritten] = useState<Lang>(langOf(residentId));
  const fill = (id: string, renter: string | undefined, l: Lang) => fillTemplate(state, templates.find((x) => x.id === id)!.body, renter ?? "", l, today);
  const [body, setBody] = useState(() => (fresh ? fill(template, residentId, written) : say(doc?.body)));
  const [name, setName] = useState(() => (fresh ? sayIn(templates[0].name, written) : say(doc?.name)));
  const [sign, setSign] = useState(fresh ? templates[0].sign : Boolean(doc?.signers));
  const [shared, setShared] = useState(doc ? doc.shared : fresh);
  const [kind, setKind] = useState<DocKind>(doc?.kind ?? (fresh ? templates[0].kind : "other"));
  const blanks = body.match(/_{10,}/g)?.length ?? 0;

  /** Another template, renter or language: everything is filled in again. */
  const again = (id: string, renter: string | undefined, l: Lang) => {
    const next = templates.find((x) => x.id === id)!;
    setBody(fill(id, renter, l));
    setName(sayIn(next.name, l));
    setKind(next.kind);
    setSign(next.sign);
  };
  const lease = state.leases.find((l) => residentId && rentersOf(l).includes(residentId) && leaseStatus(l, today) !== "ended");
  const signers = kind === "lease" && lease ? rentersOf(lease) : residentId ? [residentId] : [];

  return (
    <FormDialog
      wide={mode === "text"} title={t(doc ? "common.edit" : mode === "file" ? "doc.upload" : "doc.make")} text={doc ? undefined : t(mode === "file" ? "doc.uploadText" : "doc.makeText")} onClose={onClose}
      onSave={async (v, form) => {
        let file = doc?.file;
        const chosen = form.get("file");
        if (chosen instanceof File && chosen.size) {
          try { file = await files.save(chosen); } catch (e) { toast.error(t(e instanceof AppError ? e.key : "error.file")); return false; }
        }
        const next = await send({ type: "document.save", document: { id: doc?.id, name, kind, residentId, homeId: about.startsWith("h:") ? about.slice(2) : undefined, expires: v("expires") || undefined, shared: shared || sign, sign: sign && Boolean(residentId), file, body: mode === "text" ? body : undefined } });
        if (!next) return false;
        toast.success(t("doc.saved"));
        if (!doc) router.push(documentPath("manager", next.documents[0].id));
        return true;
      }}
    >
      {fresh && (
        <div className="grid gap-4 sm:grid-cols-3">
          <Field id="template" label={t("doc.template")}><Choice id="template" value={template} onChange={(x) => { setTemplate(x); again(x, residentId, written); }} options={templates.map((x) => [x.id, say(x.name)])} /></Field>
          <Field id="renter" label={t("ainv.resident")}><Choice id="renter" value={residentId ?? ""} onChange={(x) => { setAbout(`r:${x}`); setWritten(langOf(x)); again(template, x, langOf(x)); }} options={renters.map((r) => [r.id, r.name])} /></Field>
          <Field id="language" label={t("doc.language")}><Choice id="language" value={written} onChange={(x) => { setWritten(x as Lang); again(template, residentId, x as Lang); }} options={LANGS.map((l) => [l.id, l.label])} /></Field>
        </div>
      )}
      {mode === "file" && <Field id="file" label={t("doc.file")}><Input id="file" name="file" type="file" required={!doc} accept={FILE_TYPES.join(",")} onChange={(e) => { const f = e.target.files?.[0]; if (f && !name) setName(f.name.replace(/\.\w+$/, "").slice(0, 120)); }} /></Field>}
      <Field id="name" label={t("doc.name")}><Input id="name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></Field>
      {mode === "text" && <Field id="body" label={t("doc.text")} help={blanks ? t("doc.blanks", { n: blanks }) : undefined}><Textarea id="body" required rows={12} maxLength={20_000} value={body} onChange={(e) => setBody(e.target.value)} className="max-h-[50dvh]" /></Field>}
      <div className="grid gap-4 sm:grid-cols-2">
        {!fresh && <Field id="about" label={t("doc.about")}><Choice id="about" value={about} onChange={(x) => { setAbout(x); if (!x.startsWith("r:")) setSign(false); }} options={[["", t("doc.nothing")], ...renters.map((r) => [`r:${r.id}`, t("doc.aboutRenter", { name: r.name })] as const), ...homes.map((h) => [`h:${h.id}`, t("doc.aboutHome", { name: addressOf(h) })] as const)]} /></Field>}
        <Field id="kind" label={t("doc.kind")}><Choice id="kind" value={kind} onChange={(x) => setKind(x as DocKind)} options={DOC_KINDS.map((k) => [k, t(`docKind.${k}`)])} /></Field>
        <Field id="expires" label={`${t("doc.expires")} (${t("common.optional")})`} help={t("doc.expiresHelp")}><Input id="expires" name="expires" type="date" defaultValue={doc?.expires} /></Field>
      </div>
      <div>
        <Check checked={sign} disabled={!residentId} onChange={setSign}>{t("doc.sign")}{sign && signers.length > 0 && `: ${signers.map((id) => state.residents.find((r) => r.id === id)?.name).join(", ")}`}</Check>
        <Check checked={shared || sign} disabled={sign || !about} onChange={setShared}>{t("doc.shared")}</Check>
        {sign && <p className="mt-1 text-xs text-muted-foreground">{t("doc.signHelp")}</p>}
      </div>
      {mode === "text" && <p className="text-xs text-muted-foreground">{t("doc.legal")}</p>}
    </FormDialog>
  );
}
