"use client";

import { ChevronRight, ClipboardCheck, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useApp } from "@/client/app";
import { Choice, Empty, Field, PageHeader, Tag, useMore } from "@/components/bits";
import { FormDialog } from "@/components/form-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { addressOf } from "@/core/text";
import type { Inspection } from "@/core/types";
import { inspectionPath } from "@/lib/paths";

export default function InspectionsPage() {
  const { t, state, send, date, today } = useApp();
  const router = useRouter();
  const [starting, setStarting] = useState(false);
  const homes = [...state.homes].sort((a, b) => addressOf(a).localeCompare(addressOf(b), undefined, { numeric: true }));
  const list = [...state.inspections].sort((a, b) => Number(Boolean(a.doneAt)) - Number(Boolean(b.doneAt)) || b.on.localeCompare(a.on));
  const { shown, more } = useMore(list);
  return (
    <div className="space-y-6">
      <PageHeader title={t("insp.title")} subtitle={t("insp.subtitle")}><Button disabled={!homes.length} onClick={() => setStarting(true)}><Plus />{t("insp.new")}</Button></PageHeader>
      <Card className="py-2"><CardContent className="px-3 md:px-6">
        {list.length === 0 ? <Empty>{t("insp.empty")}</Empty> : (
          <ul className="divide-y">{shown.map((i) => {
            const home = state.homes.find((h) => h.id === i.homeId);
            const damaged = i.items.filter((x) => x.condition === "bad").length;
            return (
              <li key={i.id}><Link href={inspectionPath("manager", i.id)} className="flex min-h-14 items-center gap-3 py-3 outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring">
                <ClipboardCheck aria-hidden className="size-5 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1"><span className="block font-medium">{home && addressOf(home)}</span><span className="block text-sm text-muted-foreground">{t(`inspKind.${i.kind}`)} · {date(i.on)}</span>
                  <span className="mt-1.5 flex flex-wrap gap-1.5">
                    <Tag tone={i.doneAt ? "blue" : "yellow"}>{i.doneAt ? t("insp.done") : `${t("insp.draft")} · ${i.items.filter((x) => x.condition).length}/${i.items.length}`}</Tag>
                    {i.doneAt && i.renterIds.length > 0 && <Tag tone={i.signatures.length === i.renterIds.length ? "green" : "yellow"}>{t(i.signatures.length === i.renterIds.length ? "docState.signed" : "docState.toSign")}</Tag>}
                    {damaged > 0 && <Tag tone="red">{t("cond.bad")}: {damaged}</Tag>}
                  </span></span>
                <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              </Link></li>
            );
          })}</ul>
        )}
        {more}
      </CardContent></Card>
      {starting && (
        <FormDialog
          title={t("insp.new")} text={t("insp.newText")} confirm={t("insp.start")} onClose={() => setStarting(false)}
          onSave={async (v) => {
            const next = await send({ type: "inspection.start", homeId: v("homeId"), kind: v("kind") as Inspection["kind"], on: v("on") });
            if (next) router.push(inspectionPath("manager", next.inspections[0].id));
            return next;
          }}
        >
          <Field id="homeId" label={t("col.home")}><Choice id="homeId" options={homes.map((h) => [h.id, addressOf(h)])} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="kind" label={t("insp.kind")}><Choice id="kind" options={(["in", "out", "check"] as const).map((k) => [k, t(`inspKind.${k}`)])} /></Field>
            <Field id="on" label={t("insp.on")}><Input id="on" name="on" type="date" required defaultValue={today} /></Field>
          </div>
        </FormDialog>
      )}
    </div>
  );
}
