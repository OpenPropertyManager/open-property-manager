"use client";

import { useState } from "react";
import { useApp } from "@/client/app";
import { toCents } from "@/client/money";
import { useChosen } from "@/components/attachments";
import { Choice, Field } from "@/components/bits";
import { FormDialog, TextDialog } from "@/components/form-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FILE_TYPES } from "@/core/papers";
import { nextVisit, slotText } from "@/core/text";
import type { Contractor, Ticket } from "@/core/types";
import { bookableSlots } from "@/core/dispatch";
import { cn } from "@/lib/utils";

type Props = { job: Ticket; me: Contractor };

function OfferForm({ job, me }: Props) {
  const { t, say, state, send, busy, actor } = useApp();
  const now = new Date().toISOString();
  const zone = state.settings.timeZone;
  const slots = bookableSlots(job, me).sort((a, b) => nextVisit(a.id, now, zone).localeCompare(nextVisit(b.id, now, zone)));
  const [slot, setSlot] = useState(slots[0]?.id ?? "");
  return (
    <div className="space-y-4">
      <fieldset>
        <legend className="mb-2 font-medium">{t("jobs.when")}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {slots.map((s) => (
            <label key={s.id} className={cn("flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 has-focus-visible:ring-2 has-focus-visible:ring-ring", slot === s.id ? "border-primary bg-primary/10" : "hover:border-primary")}>
              <input type="radio" name={`slot-${job.id}`} checked={slot === s.id} onChange={() => setSlot(s.id)} className="size-4 accent-primary" /><span className="first-letter:uppercase">{say(slotText(s.id, nextVisit(s.id, now, zone)))}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <Button disabled={!slot || busy} onClick={() => send({ type: "job.accept", ticketId: job.id, slotId: slot })}>{t("jobs.accept")}</Button>
        <Button variant="outline" disabled={busy} onClick={() => send({ type: "job.decline", ticketId: job.id })}>{t("jobs.decline")}</Button>
      </div>
      {actor.role === "contractor" && <p className="text-sm text-muted-foreground">{t("jobs.contactLater")}</p>}
    </div>
  );
}

function FinishForm({ job }: { job: Ticket }) {
  const { t, send, busy } = useApp();
  const store = useChosen();
  const [free, setFree] = useState(false);
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const file = await store(f.get("file"));
        if (file === null) return;
        await send({ type: "job.complete", file, ticketId: job.id, note: String(f.get("note")), reference: String(f.get("reference")), cents: toCents(f.get("amount")) });
      }}
    >
      <Field id={`note-${job.id}`} label={t("jobs.note")}><Textarea id={`note-${job.id}`} name="note" required rows={2} maxLength={280} placeholder={t("jobs.notePlaceholder")} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={`amount-${job.id}`} label={t("jobs.amount")} help={t("jobs.free")}><Input id={`amount-${job.id}`} name="amount" required inputMode="decimal" pattern="[0-9.,]+" onChange={(e) => setFree(toCents(e.target.value) === 0)} /></Field>
        <Field id={`ref-${job.id}`} label={t("jobs.reference")}><Input id={`ref-${job.id}`} name="reference" maxLength={40} required={!free} /></Field>
      </div>
      {!free && <Field id={`file-${job.id}`} label={`${t("file.bill")} (${t("common.optional")})`}><Input id={`file-${job.id}`} name="file" type="file" accept={FILE_TYPES.join(",")} /></Field>}
      <Button type="submit" disabled={busy}>{t("jobs.finish")}</Button>
    </form>
  );
}

/** Another time, or not at all. The renter and the manager hear about both. */
function ChangeVisit({ job, me }: Props) {
  const { t, say, state, send } = useApp();
  const [dialog, setDialog] = useState<"move" | "cancel">();
  const now = new Date().toISOString();
  const zone = state.settings.timeZone;
  const slots = bookableSlots(job, me);
  const close = () => setDialog(undefined);
  return (
    <div className="flex flex-wrap gap-2 border-t pt-4">
      {job.urgency !== "emergency" && slots.length > 0 && <Button size="sm" variant="outline" onClick={() => setDialog("move")}>{t("jobs.move")}</Button>}
      <Button size="sm" variant="ghost" onClick={() => setDialog("cancel")}>{t("jobs.cant")}</Button>
      {dialog === "move" && <FormDialog title={t("jobs.move")} text={t("jobs.moveText")} onClose={close} onSave={(v) => send({ type: "job.reschedule", ticketId: job.id, slotId: v("slot"), reason: v("reason") || undefined })}><Field id="slot" label={t("jobs.when")}><Choice id="slot" options={slots.map((s) => [s.id, say(slotText(s.id, nextVisit(s.id, now, zone)))])} /></Field><Field id="reason" label={t("jobs.moveReason")} help={t("jobs.moveReasonHelp")}><Input id="reason" name="reason" maxLength={280} /></Field></FormDialog>}
      {dialog === "cancel" && <TextDialog title={t("jobs.cant")} text={t("jobs.cantText")} label={t("jobs.reason")} onClose={close} onSave={(reason) => send({ type: "job.cancel", ticketId: job.id, reason })} />}
    </div>
  );
}

/** What a contractor does with a job. A manager uses the same forms for contractors who only have a phone. */
export function JobForms({ job, me }: Props) {
  if (job.status === "offered") return <OfferForm job={job} me={me} />;
  return job.status === "accepted" ? <><FinishForm job={job} /><ChangeVisit job={job} me={me} /></> : null;
}
