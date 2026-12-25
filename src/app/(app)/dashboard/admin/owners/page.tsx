"use client";

import { Archive, ArchiveRestore, Copy, FilePlus2, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/client/app";
import { AppError, call } from "@/client/backends";
import { fromCents, toCents } from "@/client/money";
import { Empty, Field, PageHeader, Tag } from "@/components/bits";
import { StatementLines } from "@/components/statement";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { draftStatement, monthBefore, statementTotal } from "@/core/owners";
import { addressOf } from "@/core/text";
import type { Owner } from "@/core/types";
import { statementPath } from "@/lib/paths";

const today = () => new Date().toISOString().slice(0, 10);

function OwnerDialog({ owner, onClose }: { owner?: Owner; onClose: () => void }) {
  const { t, state, send, busy } = useApp();
  const [homes, setHomes] = useState(() => state.homes.filter((h) => owner && h.ownerId === owner.id).map((h) => h.id));
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const v = (k: string) => String(f.get(k) ?? "");
            if (await send({ type: "owner.save", owner: { id: owner?.id, name: v("name"), email: v("email"), feeBp: toCents(v("fee")), since: v("since") }, homeIds: homes })) { toast.success(t("common.saved")); onClose(); }
          }}
        >
          <DialogHeader><DialogTitle>{t(owner ? "own.edit" : "own.new")}</DialogTitle><DialogDescription>{t("own.formText")}</DialogDescription></DialogHeader>
          <Field id="name" label={t("common.name")}><Input id="name" name="name" required maxLength={80} defaultValue={owner?.name} /></Field>
          <Field id="email" label={t("common.email")}><Input id="email" name="email" type="email" required maxLength={120} defaultValue={owner?.email} /></Field>
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <Field id="fee" label={t("own.fee")}><Input id="fee" name="fee" inputMode="decimal" required pattern="[0-9]+([.,][0-9]{1,2})?" defaultValue={owner ? fromCents(owner.feeBp) : ""} /></Field>
            <Field id="since" label={t("own.since")} help={t("own.sinceHelp")}><Input id="since" name="since" type="date" required defaultValue={owner?.since ?? `${today().slice(0, 7)}-01`} /></Field>
          </div>
          <fieldset>
            <legend className="mb-1 text-sm font-medium">{t("own.homes")}</legend>
            <div className="max-h-52 overflow-y-auto rounded-lg border px-3 py-1">
              {state.homes.map((h) => {
                const other = h.ownerId && h.ownerId !== owner?.id ? state.owners.find((o) => o.id === h.ownerId)?.name : undefined;
                return <label key={h.id} className="flex min-h-9 items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-primary" checked={homes.includes(h.id)} onChange={(e) => setHomes(e.target.checked ? [...homes, h.id] : homes.filter((x) => x !== h.id))} />{addressOf(h)}{other && <span className="text-muted-foreground">({t("own.otherOwner", { name: other })})</span>}</label>;
              })}
            </div>
          </fieldset>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>{t("common.cancel")}</Button><Button type="submit" disabled={busy}>{t("common.save")}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function StatementDialog({ owner, onClose }: { owner: Owner; onClose: () => void }) {
  const { t, state, send, busy } = useApp();
  const [month, setMonth] = useState(() => {
    const before = monthBefore(today());
    return state.statements.some((s) => s.ownerId === owner.id && s.month >= before) ? today().slice(0, 7) : before;
  });
  const lines = /^\d{4}-\d{2}$/.test(month) ? draftStatement(state, owner.id, month) : [];
  const exists = state.statements.some((s) => s.ownerId === owner.id && s.month >= month);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>{t("stmt.make")}: {owner.name}</DialogTitle><DialogDescription>{t("stmt.text")}</DialogDescription></DialogHeader>
        <Field id="month" label={t("inv.month")}><Input id="month" type="month" required max={today().slice(0, 7)} value={month} onChange={(e) => setMonth(e.target.value)} className="max-w-52" /></Field>
        {exists || !lines.length ? <p className="rounded-lg bg-accent p-3 text-sm text-accent-foreground" role="status">{t(exists ? "error.statementExists" : "stmt.nothing")}</p> : <StatementLines lines={lines} />}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t("common.cancel")}</Button>
          <Button disabled={busy || exists || !lines.length} onClick={async () => { if (await send({ type: "statement.publish", ownerId: owner.id, month, totalCents: statementTotal({ lines }) })) { toast.success(t("stmt.published")); onClose(); } }}>{t("stmt.publish")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function OwnersPage() {
  const { t, state, send, busy, session, money, month, date } = useApp();
  const [editing, setEditing] = useState<Owner | "new">();
  const [settling, setSettling] = useState<Owner>();
  const list = [...state.owners].sort((a, b) => Number(a.archived) - Number(b.archived) || a.name.localeCompare(b.name));
  const copyLink = async (o: Owner) => {
    try {
      const { url } = await call<{ url: string }>("/api/invitations", { method: "POST", body: JSON.stringify({ role: "owner", personId: o.id }) });
      await navigator.clipboard.writeText(url);
      toast.success(t("res.copied"));
    } catch (e) {
      toast.error(t(e instanceof AppError ? e.key : "error.unknown"));
    }
  };
  return (
    <div className="space-y-6">
      <PageHeader title={t("own.title")} subtitle={t("own.subtitle")}><Button onClick={() => setEditing("new")}><Plus />{t("own.new")}</Button></PageHeader>
      <Card><CardContent className="px-3 md:px-6">
        {list.length === 0 ? <Empty>{t("own.empty")}</Empty> : (
          <Table className="stack">
            <TableHeader><TableRow><TableHead>{t("common.name")}</TableHead><TableHead className="hidden sm:table-cell">{t("own.homes")}</TableHead><TableHead className="hidden md:table-cell">{t("own.feeShort")}</TableHead><TableHead className="text-right">{t("common.actions")}</TableHead></TableRow></TableHeader>
            <TableBody>
              {list.map((o) => (
                <TableRow key={o.id} className={o.archived ? "opacity-70" : ""}>
                  <TableCell className="whitespace-normal"><p className="font-medium">{o.name} {o.archived && <Tag tone="gray">{t("why.archived")}</Tag>}</p><p className="text-sm break-all text-muted-foreground">{o.email}</p></TableCell>
                  <TableCell className="hidden sm:table-cell">{state.homes.filter((h) => h.ownerId === o.id).length}</TableCell>
                  <TableCell className="hidden tabular-nums md:table-cell">{o.feeBp / 100}%</TableCell>
                  <TableCell><div className="flex flex-wrap gap-2 sm:justify-end">
                    {!o.archived && <Button size="sm" variant="outline" aria-label={`${t("stmt.make")}: ${o.name}`} onClick={() => setSettling(o)}><FilePlus2 /><span className="hidden lg:inline">{t("stmt.make")}</span></Button>}
                    {session?.mode === "live" && !o.archived && <Button size="sm" variant="outline" aria-label={`${t("res.copy")}: ${o.name}`} onClick={() => copyLink(o)}><Copy /></Button>}
                    <Button size="sm" variant="outline" aria-label={`${t("common.edit")}: ${o.name}`} onClick={() => setEditing(o)}><Pencil /></Button>
                    <Button size="sm" variant="outline" disabled={busy} aria-label={`${t(o.archived ? "own.restore" : "own.archive")}: ${o.name}`} onClick={() => send({ type: "owner.archive", ownerId: o.id, archived: !o.archived })}>{o.archived ? <ArchiveRestore /> : <Archive />}</Button>
                  </div></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent></Card>
      <Card className="gap-3">
        <CardHeader><CardTitle>{t("stmt.title")}</CardTitle></CardHeader>
        <CardContent>
          {state.statements.length === 0 ? <p className="text-sm text-muted-foreground">{t("stmt.empty")}</p> : (
            <ul className="divide-y">{state.statements.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 py-2.5 text-sm"><span><Link href={statementPath("manager", s.id)} className="font-medium underline-offset-4 hover:underline">{state.owners.find((o) => o.id === s.ownerId)?.name} · {month(s.month)}</Link><span className="block text-muted-foreground">{s.id} · {t("stmt.at", { date: date(s.at) })}</span></span><span className="font-medium tabular-nums">{money(statementTotal(s))}</span></li>
            ))}</ul>
          )}
        </CardContent>
      </Card>
      {editing && <OwnerDialog owner={editing === "new" ? undefined : editing} onClose={() => setEditing(undefined)} />}
      {settling && <StatementDialog owner={settling} onClose={() => setSettling(undefined)} />}
    </div>
  );
}
