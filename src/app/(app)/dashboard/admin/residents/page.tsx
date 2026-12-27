"use client";

import { Copy, ExternalLink, Import, Mail, Pencil, Plus, Trash2, UserCheck, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/client/app";
import { AppError, call } from "@/client/backends";
import { Empty, PageHeader, SearchInput, StatCard, Tag, useMore, type Tone } from "@/components/bits";
import { ConfirmDialog } from "@/components/form-dialog";
import { ImportDialog } from "@/components/import-dialog";
import { MoveOutDialog, ResidentDialog } from "@/components/resident-dialogs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { addressOf } from "@/core/text";
import type { Resident, ResidentStatus } from "@/core/types";
import { adminResidentPath, PATHS } from "@/lib/paths";

const TONE: Record<ResidentStatus, Tone> = { imported: "gray", invited: "yellow", active: "green", moved_out: "gray" };

export default function ResidentsPage() {
  const { t, state, send, busy, date, session, switchTo } = useApp();
  const [query, setQuery] = useState("");
  const [importing, setImporting] = useState(false);
  const [leaving, setLeaving] = useState<Resident>();
  const [editing, setEditing] = useState<Resident | "new">();
  const [removing, setRemoving] = useState<Resident>();
  const current = state.residents.filter((r) => r.status !== "moved_out");
  const homeOf = (r: Resident) => state.homes.find((h) => h.id === r.homeId);
  const order: Record<ResidentStatus, number> = { imported: 0, invited: 1, active: 2, moved_out: 3 };
  const list = state.residents
    .filter((r) => { const h = homeOf(r); return `${r.name} ${r.email} ${r.phone} ${h ? addressOf(h) : ""}`.toLowerCase().includes(query.trim().toLowerCase()); })
    .sort((a, b) => order[a.status] - order[b.status] || a.name.localeCompare(b.name));

  const { shown, more } = useMore(list);
  const waiting = list.filter((r) => r.status === "imported");

  const copyLink = async (r: Resident) => {
    try {
      const { url, mailed } = await call<{ url: string; mailed: boolean }>("/api/invitations", { method: "POST", body: JSON.stringify({ role: "tenant", personId: r.id }) });
      await navigator.clipboard.writeText(url);
      toast.success(mailed ? t("res.mailed", { email: r.email }) : t("res.copied"));
    } catch (e) {
      toast.error(t(e instanceof AppError ? e.key : "error.unknown"));
    }
  };
  const invite = async (r: Resident) => {
    if (!(await send({ type: "resident.invite", residentId: r.id }))) return;
    if (session?.mode === "live") await copyLink(r);
    else toast.success(t("res.invited", { name: r.name }));
  };

  /** One by one, so a wrong address stops only that one. */
  const inviteAll = async () => {
    let sent = 0;
    for (const r of waiting) {
      if (!(await send({ type: "resident.invite", residentId: r.id }))) break;
      try {
        if (session?.mode === "live") await call("/api/invitations", { method: "POST", body: JSON.stringify({ role: "tenant", personId: r.id }) });
        sent++;
      } catch (e) {
        toast.error(`${r.name}: ${t(e instanceof AppError ? e.key : "error.unknown")}`);
      }
    }
    toast.success(t("res.invitedAll", { n: sent }));
  };

  return (
    <div className="space-y-6">
      <PageHeader title={t("res.title")} subtitle={t("res.subtitle")}><Button variant="outline" onClick={() => setEditing("new")}><Plus />{t("res.add")}</Button><Button onClick={() => setImporting(true)}><Import />{t("res.import")}</Button></PageHeader>
      <div className="grid grid-cols-2 gap-4 max-md:gap-2 @3xl/main:grid-cols-3 @max-3xl/main:[&>*:nth-child(3)]:col-span-2">
        <StatCard title={t("res.total")} value={current.length} sub={t("res.totalSub")} icon={Users} />
        <StatCard title={t("res.active")} value={current.filter((r) => r.status === "active").length} sub={t("res.activeSub")} icon={UserCheck} tone="green" />
        <StatCard title={t("res.pending")} value={current.filter((r) => r.status !== "active").length} sub={t("res.pendingSub")} icon={UserPlus} tone="yellow" />
      </div>
      <Card>
        <CardHeader className="flex flex-wrap items-center gap-3"><SearchInput value={query} onChange={setQuery} label={t("res.search")} />{waiting.length > 1 && (session?.mode === "demo" || session?.mail) && <Button variant="outline" className="h-auto min-h-9 max-w-full whitespace-normal max-lg:min-h-11" disabled={busy} onClick={inviteAll}><Mail />{t("res.inviteAll")} ({waiting.length})</Button>}</CardHeader>
        <CardContent className="px-3 md:px-6">
          {list.length === 0 ? <Empty>{t(query ? "common.noResults" : "res.empty")}</Empty> : (
            <Table className="stack">
              <TableHeader><TableRow><TableHead>{t("common.name")}</TableHead><TableHead className="hidden md:table-cell">{t("col.home")}</TableHead><TableHead className="hidden lg:table-cell">{t("res.lease")}</TableHead><TableHead>{t("common.status")}</TableHead><TableHead className="text-right">{t("common.actions")}</TableHead></TableRow></TableHeader>
              <TableBody>
                {shown.map((r) => {
                  const h = homeOf(r);
                  return (
                    <TableRow key={r.id}>
                      <TableCell className="whitespace-normal"><Link href={adminResidentPath(r.id)} className="tap font-medium underline-offset-4 hover:underline">{r.name}</Link><p className="hidden text-sm break-all text-muted-foreground sm:block">{r.email}</p></TableCell>
                      <TableCell className="hidden md:table-cell">{h && addressOf(h)}</TableCell>
                      <TableCell className="hidden lg:table-cell">{date(r.leaseStart)}</TableCell>
                      <TableCell><Tag tone={TONE[r.status]}>{t(`resStatus.${r.status}`)}</Tag></TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-2 sm:justify-end">
                          {r.status === "imported" && <Button size="sm" disabled={busy} onClick={() => invite(r)}><Mail />{t("res.invite")}</Button>}
                          {r.status === "invited" && (session?.mode === "demo"
                            ? <Button size="sm" variant="outline" onClick={() => switchTo({ role: "tenant", id: r.id }, PATHS.onboarding)}><ExternalLink />{t("res.open")}</Button>
                            : <Button size="sm" variant="outline" onClick={() => copyLink(r)}><Copy />{t("res.copy")}</Button>)}
                          {r.status === "active" && <Button size="sm" variant="outline" onClick={() => setLeaving(r)}>{t("res.moveOut")}</Button>}
                          {r.status === "moved_out" && <Button size="sm" variant="outline" disabled={busy} onClick={async () => { if (await send({ type: "resident.restore", residentId: r.id })) toast.success(t("res.restored", { name: r.name })); }}>{t("con.restore")}</Button>}
                          {r.status !== "moved_out" && <Button size="sm" variant="ghost" aria-label={`${t("common.edit")}: ${r.name}`} onClick={() => setEditing(r)}><Pencil /></Button>}
                          {(r.status === "imported" || r.status === "invited") && <Button size="sm" variant="ghost" aria-label={`${t("common.remove")}: ${r.name}`} onClick={() => setRemoving(r)}><Trash2 /></Button>}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
          {more}
        </CardContent>
      </Card>
      {importing && <ImportDialog onClose={() => setImporting(false)} />}
      {editing && <ResidentDialog resident={editing === "new" ? undefined : editing} onClose={() => setEditing(undefined)} />}
      {leaving && <MoveOutDialog resident={leaving} onClose={() => setLeaving(undefined)} />}
      {removing && <ConfirmDialog title={t("res.removeTitle", { name: removing.name })} text={t("res.removeText")} confirm={t("common.remove")} onClose={() => setRemoving(undefined)} onConfirm={() => send({ type: "resident.remove", residentId: removing.id })} />}
    </div>
  );
}
