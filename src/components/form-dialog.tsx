"use client";

import type { ReactNode } from "react";
import { useApp } from "@/client/app";
import { Field } from "@/components/bits";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

type Base = { title: string; text?: string; confirm?: string; onClose: () => void };

/** A dialog with one form. It closes when `onSave` returns something truthy. */
export function FormDialog({ title, text, confirm, onClose, onSave, disabled, wide, children }: Base & { onSave: (value: (name: string) => string, form: FormData) => Promise<unknown>; disabled?: boolean; wide?: boolean; children: ReactNode }) {
  const { t, busy } = useApp();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={cn("max-h-[90dvh] overflow-y-auto", wide && "sm:max-w-2xl")}>
        <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); if (await onSave((k) => String(f.get(k) ?? "").trim(), f)) onClose(); }}>
          <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription className={text ? undefined : "sr-only"}>{text ?? title}</DialogDescription></DialogHeader>
          {children}
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>{t("common.cancel")}</Button><Button type="submit" disabled={busy || disabled}>{confirm ?? t("common.save")}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Asks for one text, such as a reason or an answer. */
export function TextDialog({ label, max = 280, value, onSave, ...rest }: Base & { label: string; max?: number; value?: string; onSave: (text: string) => Promise<unknown> }) {
  return (
    <FormDialog {...rest} onSave={(v) => onSave(v("text"))}>
      <Field id="text" label={label}><Textarea id="text" name="text" required rows={3} maxLength={max} defaultValue={value} /></Field>
    </FormDialog>
  );
}

export function ConfirmDialog({ title, text, confirm, onClose, onConfirm }: Base & { onConfirm: () => void }) {
  const { t } = useApp();
  return (
    <AlertDialog open onOpenChange={(o) => !o && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>{title}</AlertDialogTitle><AlertDialogDescription>{text}</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel><AlertDialogAction onClick={onConfirm}>{confirm ?? title}</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
