"use client";

import { toast } from "sonner";
import { useApp } from "@/client/app";
import { Field } from "@/components/bits";
import { FormDialog } from "@/components/form-dialog";
import { Input } from "@/components/ui/input";
import type { Home } from "@/core/types";

const FIELDS = [["street", 80], ["number", 12], ["postalCode", 12], ["city", 60]] as const;

export function AddressDialog({ home, onClose }: { home?: Home; onClose: () => void }) {
  const { t, send } = useApp();
  return (
    <FormDialog
      title={t(home ? "homes.editAddress" : "homes.add")} text={home ? undefined : t("homes.addText")} onClose={onClose}
      onSave={async (v) => {
        const saved = await send({ type: "home.save", home: { id: home?.id, street: v("street"), number: v("number"), postalCode: v("postalCode"), city: v("city") } });
        if (saved) toast.success(t("common.saved"));
        return saved;
      }}
    >
      {FIELDS.map(([k, max]) => <Field key={k} id={k} label={t(`homes.${k}`)}><Input id={k} name={k} required maxLength={max} defaultValue={home?.[k]} /></Field>)}
    </FormDialog>
  );
}
