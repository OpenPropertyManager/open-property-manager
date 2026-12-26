"use client";

import { Download, FileImage, FileText, Paperclip, Plus, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/client/app";
import { AppError } from "@/client/backends";
import { download, useFile, useFiles } from "@/client/files";
import { Check, Field } from "@/components/bits";
import { ConfirmDialog, FormDialog } from "@/components/form-dialog";
import { FileBody } from "@/components/papers";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { FILE_TYPES } from "@/core/papers";
import type { Attachment, FileRef, Ticket } from "@/core/types";

const KIND: Record<string, string> = { "application/pdf": "PDF", "image/jpeg": "JPG", "image/png": "PNG", "image/webp": "WebP" };
const sizeOf = (bytes: number) => (bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`);

/** Shows a file without leaving the page. */
export function FileDialog({ file, name, onClose }: { file: FileRef; name: string; onClose: () => void }) {
  const { t } = useApp();
  const blob = useFile(file);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-w-3xl">
        <DialogHeader className="pr-8"><DialogTitle className="break-words">{name}</DialogTitle><DialogDescription>{KIND[file.mime]}{blob && ` · ${sizeOf(blob.size)}`}</DialogDescription></DialogHeader>
        {blob && <Button variant="outline" className="justify-self-start" onClick={() => download(blob, `${name}.${(KIND[file.mime] ?? "").toLowerCase()}`)}><Download />{t("file.download")}</Button>}
        <FileBody blob={blob} mime={file.mime} name={name} />
      </DialogContent>
    </Dialog>
  );
}

/** A button that opens one file, such as a contractor's invoice. */
export function FileButton({ file, name, label }: { file: FileRef; name: string; label?: string }) {
  const { t } = useApp();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="outline" aria-label={label ?? t("file.open", { name })} onClick={() => setOpen(true)}>{file.mime === "application/pdf" ? <FileText /> : <FileImage />}{KIND[file.mime]}</Button>
      {open && <FileDialog file={file} name={name} onClose={() => setOpen(false)} />}
    </>
  );
}

/** Stores the chosen file, or says why not. Undefined: nothing was chosen. */
export function useChosen() {
  const { t } = useApp();
  const files = useFiles();
  return async (chosen: FormDataEntryValue | null): Promise<FileRef | undefined | null> => {
    if (!(chosen instanceof File) || !chosen.size) return undefined;
    try { return await (chosen.type.startsWith("image/") ? files.savePhoto(chosen) : files.save(chosen)); } catch (e) { toast.error(t(e instanceof AppError ? e.key : "error.file")); return null; }
  };
}

function AddFile({ ticket, onClose }: { ticket: Ticket; onClose: () => void }) {
  const { t, actor, send } = useApp();
  const store = useChosen();
  const office = actor.role === "manager";
  const [name, setName] = useState("");
  const [renter, setRenter] = useState(false);
  const [contractor, setContractor] = useState(true);
  return (
    <FormDialog
      title={t("file.add")} text={t("file.addText")} onClose={onClose}
      onSave={async (_, form) => {
        const file = await store(form.get("file"));
        if (!file || !(await send({ type: "ticket.attach", ticketId: ticket.id, name, file, ...(office && { seenBy: [...(renter ? ["tenant" as const] : []), ...(contractor ? ["contractor" as const] : [])] }) }))) return false;
        toast.success(t("file.added"));
        return true;
      }}
    >
      <Field id="attachment" label={t("doc.file")}><Input id="attachment" name="file" type="file" required accept={FILE_TYPES.join(",")} onChange={(e) => { const f = e.target.files?.[0]; if (f && !name) setName(f.name.replace(/\.\w+$/, "").slice(0, 120)); }} /></Field>
      <Field id="attachment-name" label={t("file.name")}><Input id="attachment-name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></Field>
      {office ? <div>{ticket.residentId && <Check checked={renter} onChange={setRenter}>{t("file.seenTenant")}</Check>}<Check checked={contractor} onChange={setContractor}>{t("file.seenContractor")}</Check></div>
        : <p className="text-sm text-muted-foreground">{t(actor.role === "contractor" ? "file.whoContractor" : "file.whoTenant")}</p>}
    </FormDialog>
  );
}

/** Everything that belongs to a repair besides the conversation: quotes, reports, photos of the result. */
export function TicketFiles({ ticket, plain }: { ticket: Ticket; /** Inside another card. */ plain?: boolean }) {
  const { t, say, state, actor, date, send } = useApp();
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<Attachment>();
  const [removing, setRemoving] = useState<Attachment>();
  const all = ticket.files ?? [];
  const from = (a: Attachment) => (a.from.role === "contractor" ? state.contractors.find((c) => c.id === a.from.id)?.name : a.from.role === "tenant" ? state.residents.find((r) => r.id === a.from.id)?.name : state.settings.orgName) ?? t(`role.${a.from.role}`);
  const mine = (a: Attachment) => actor.role === "manager" || (a.from.role === actor.role && a.from.id === actor.id);
  const shared = (a: Attachment) => actor.role === "manager" && a.from.role !== "tenant" && a.seenBy.includes("tenant") && ` · ${t("file.seenTenant")}`;
  const add = <Button size="sm" variant="outline" disabled={all.length >= 12} onClick={() => setAdding(true)}><Plus />{t("file.add")}</Button>;
  const body = (
    <>
      {all.length === 0 && !plain && <p className="text-sm text-muted-foreground">{t("file.none")}</p>}
      {all.length > 0 && (
        <ul className="divide-y">
          {all.map((a) => {
            const Icon = a.file.mime === "application/pdf" ? FileText : FileImage;
            return (
              <li key={a.id} className="flex items-center gap-2">
                <button type="button" onClick={() => setOpen(a)} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-md py-2 text-left outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring">
                  <span className={`tile ${a.file.mime === "application/pdf" ? "tint-red" : "tint-blue"}`}><Icon aria-hidden className="size-4.5" /></span>
                  <span className="min-w-0"><span className="block font-medium break-words">{say(a.name)}</span><span className="block text-xs text-muted-foreground">{[KIND[a.file.mime], a.file.size > 0 && sizeOf(a.file.size), from(a), date(a.at)].filter(Boolean).join(" · ")}{shared(a)}</span></span>
                </button>
                {mine(a) && <Button size="icon" variant="ghost" aria-label={t("file.remove", { name: say(a.name) })} onClick={() => setRemoving(a)}><X /></Button>}
              </li>
            );
          })}
        </ul>
      )}
      {adding && <AddFile ticket={ticket} onClose={() => setAdding(false)} />}
      {open && <FileDialog file={open.file} name={say(open.name)} onClose={() => setOpen(undefined)} />}
      {removing && <ConfirmDialog title={t("file.removeTitle")} text={t("file.removeText", { name: say(removing.name) })} confirm={t("common.remove")} onClose={() => setRemoving(undefined)} onConfirm={async () => { if (await send({ type: "ticket.detach", ticketId: ticket.id, attachmentId: removing.id })) setRemoving(undefined); }} />}
    </>
  );
  if (plain) return <section aria-label={t("file.title")} className="space-y-2"><div className="flex items-center justify-between gap-2"><h3 className="text-sm font-medium">{t("file.title")}</h3>{add}</div>{body}</section>;
  return (
    <Card className="gap-3">
      <CardHeader className="flex flex-row items-center justify-between gap-2"><CardTitle className="flex items-center gap-2"><Paperclip className="h-5 w-5" />{t("file.title")}{all.length > 0 && <span className="font-normal text-muted-foreground">{all.length}</span>}</CardTitle>{add}</CardHeader>
      <CardContent>{body}</CardContent>
    </Card>
  );
}
