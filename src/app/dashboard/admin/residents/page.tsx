"use client";

import { Copy, ExternalLink, Import, Mail, UserCheck, UserPlus, Users } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/client/app";
import { AppError, call } from "@/client/backends";
import { Empty, PageHeader, SearchInput, StatCard, Tag, type Tone } from "@/components/bits";
import { ImportDialog } from "@/components/import-dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { addressOf } from "@/core/text";
import type { Resident, ResidentStatus } from "@/core/types";
import { PATHS } from "@/lib/paths";

const TONE: Record<ResidentStatus, Tone> = { imported: "gray", invited: "yellow", active: "green", moved_out: "gray" };

export default function ResidentsPage() {
  const { t, state, send, busy, date, session, switchTo } = useApp();
  const [query, setQuery] = useState("");
  const [importing, setImporting] = useState(false);
  const [leaving, setLeaving] = useState<Resident>();
  const current = state.residents.filter((r) => r.status !== "moved_out");
  const homeOf = (r: Resident) => state.homes.find((h) => h.id === r.homeId);
  const order: Record<ResidentStatus, number> = { imported: 0, invited: 1, active: 2, moved_out: 3 };
  const list = state.residents
    .filter((r) => { const h = homeOf(r); return `${r.name} ${r.email} ${h ? addressOf(h) : ""}`.toLowerCase().includes(query.trim().toLowerCase()); })
    .sort((a, b) => order[a.status] - order[b.status] || a.name.localeCompare(b.name));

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

  return (
    <div className="space-y-6">
      <PageHeader title={t("res.title")} subtitle={t("res.subtitle")}><Button onClick={() => setImporting(true)}><Import />{t("res.import")}</Button></PageHeader>
      <div className="grid grid-cols-2 gap-4 @3xl/main:grid-cols-3">
        <StatCard title={t("res.total")} value={current.length} sub={t("res.totalSub")} icon={Users} />
        <StatCard title={t("res.active")} value={current.filter((r) => r.status === "active").length} sub={t("res.activeSub")} icon={UserCheck} tone="text-green-500" />
        <StatCard title={t("res.pending")} value={current.filter((r) => r.status !== "active").length} sub={t("res.pendingSub")} icon={UserPlus} tone="text-yellow-500" />
      </div>
      <Card>
        <CardHeader><SearchInput value={query} onChange={setQuery} label={t("res.search")} /></CardHeader>
        <CardContent className="px-3 md:px-6">
          {list.length === 0 ? <Empty>{t("common.noResults")}</Empty> : (
            <Table>
              <TableHeader><TableRow><TableHead>{t("common.name")}</TableHead><TableHead className="hidden md:table-cell">{t("col.home")}</TableHead><TableHead className="hidden lg:table-cell">{t("res.lease")}</TableHead><TableHead>{t("common.status")}</TableHead><TableHead className="text-right">{t("common.actions")}</TableHead></TableRow></TableHeader>
              <TableBody>
                {list.map((r) => {
                  const h = homeOf(r);
                  return (
                    <TableRow key={r.id}>
                      <TableCell className="whitespace-normal"><p className="font-medium">{r.name}</p><p className="hidden text-sm break-all text-muted-foreground sm:block">{r.email}</p></TableCell>
                      <TableCell className="hidden md:table-cell">{h && addressOf(h)}</TableCell>
                      <TableCell className="hidden lg:table-cell">{date(r.leaseStart)}</TableCell>
                      <TableCell><Tag tone={TONE[r.status]}>{t(`resStatus.${r.status}`)}</Tag></TableCell>
                      <TableCell>
                        <div className="flex flex-wrap justify-end gap-2">
                          {r.status === "imported" && <Button size="sm" disabled={busy} onClick={() => invite(r)}><Mail />{t("res.invite")}</Button>}
                          {r.status === "invited" && (session?.mode === "demo"
                            ? <Button size="sm" variant="outline" onClick={() => switchTo({ role: "tenant", id: r.id }, PATHS.onboarding)}><ExternalLink />{t("res.open")}</Button>
                            : <Button size="sm" variant="outline" onClick={() => copyLink(r)}><Copy />{t("res.copy")}</Button>)}
                          {r.status === "active" && <Button size="sm" variant="outline" onClick={() => setLeaving(r)}>{t("res.moveOut")}</Button>}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      {importing && <ImportDialog onClose={() => setImporting(false)} />}
      <AlertDialog open={Boolean(leaving)} onOpenChange={(o) => !o && setLeaving(undefined)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>{t("res.moveOutTitle", { name: leaving?.name ?? "" })}</AlertDialogTitle><AlertDialogDescription>{t("res.moveOutText")}</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel><AlertDialogAction onClick={() => leaving && send({ type: "resident.moveOut", residentId: leaving.id })}>{t("res.moveOut")}</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
