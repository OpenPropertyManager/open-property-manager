"use client";

import { useApp } from "@/client/app";
import { Field } from "@/components/bits";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Lang } from "@/core/types";
import { LANGS } from "@/i18n/catalog";

export type Person = { phone: string; lang: Lang; contactBy: "email" | "phone" };

export function PersonFields({ value, onChange }: { value: Person; onChange: (p: Person) => void }) {
  const { t } = useApp();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field id="phone" label={t("common.phone")}><Input id="phone" type="tel" autoComplete="tel" required maxLength={30} value={value.phone} onChange={(e) => onChange({ ...value, phone: e.target.value })} /></Field>
      <Field id="lang" label={t("profile.language")}>
        <Select value={value.lang} onValueChange={(l) => onChange({ ...value, lang: l as Lang })}>
          <SelectTrigger id="lang" className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>{LANGS.map((l) => <SelectItem key={l.id} value={l.id}>{l.label}</SelectItem>)}</SelectContent>
        </Select>
      </Field>
      <Field id="contactBy" label={t("profile.contactBy")}>
        <Select value={value.contactBy} onValueChange={(c) => onChange({ ...value, contactBy: c as Person["contactBy"] })}>
          <SelectTrigger id="contactBy" className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="email">{t("common.email")}</SelectItem><SelectItem value="phone">{t("common.phone")}</SelectItem></SelectContent>
        </Select>
      </Field>
    </div>
  );
}
