"use client";

import Link from "next/link";
import { useState } from "react";
import { useApp } from "@/client/app";
import { Empty, PageHeader, Tag } from "@/components/bits";
import { TextDialog } from "@/components/form-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { ContactRequest } from "@/core/types";
import { adminResidentPath } from "@/lib/paths";

export default function RequestsPage() {
  const { t, say, state, send, busy, ago } = useApp();
  const [answering, setAnswering] = useState<ContactRequest>();
  const list = [...state.requests].sort((a, b) => Number(a.resolved) - Number(b.resolved) || b.at.localeCompare(a.at));
  return (
    <div className="space-y-6">
      <PageHeader title={t("req.title")} subtitle={t("req.subtitle")} />
      {list.length === 0 && <Empty>{t("req.empty")}</Empty>}
      {list.map((r) => {
        const who = state.residents.find((x) => x.id === r.residentId);
        return (
          <Card key={r.id} className="py-5"><CardContent className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
            <div className="min-w-0"><p className="font-medium">{who && <Link href={adminResidentPath(who.id)} className="underline-offset-4 hover:underline">{who.name}</Link>} <span className="font-normal text-muted-foreground">{who?.email}</span></p><p className="mt-1 break-words whitespace-pre-wrap">{say(r.message)}</p><p className="mt-1 text-sm text-muted-foreground">{ago(r.at)}</p>{r.answer && <p className="mt-2 rounded-lg bg-accent p-3 text-sm whitespace-pre-wrap text-accent-foreground">{r.answer}</p>}</div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">{!r.answer && <Button size="sm" onClick={() => setAnswering(r)}>{t("ainv.answer")}</Button>}{r.resolved && <Tag tone="green">{t("contact.resolved")}</Tag>}<Button size="sm" variant="outline" disabled={busy} onClick={() => send({ type: "request.resolve", requestId: r.id, resolved: !r.resolved })}>{t(r.resolved ? "req.reopen" : "req.resolve")}</Button></div>
          </CardContent></Card>
        );
      })}
      {answering && <TextDialog title={t("req.answerTitle")} text={say(answering.message)} label={t("ainv.answerLabel")} max={1000} confirm={t("contact.send")} onClose={() => setAnswering(undefined)} onSave={(answer) => send({ type: "request.answer", requestId: answering.id, answer })} />}
    </div>
  );
}
