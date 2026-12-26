"use client";

import { Copy, ExternalLink, Import, Mail, Pencil, Plus, Trash2, UserCheck, UserPlus, Users } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/client/app";
import { AppError, call } from "@/client/backends";
import { Choice, Empty, Field, PageHeader, SearchInput, StatCard, Tag, useMore, type Tone } from "@/components/bits";
import { ConfirmDialog, FormDialog } from "@/components/form-dialog";
import { ImportDialog } from "@/components/import-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { balanceOf, invoicesOf, leaseStatus, rentersOf } from "@/core/rent";
import { addressOf } from "@/core/text";
import { LANGS } from "@/i18n/catalog";
import type { Lang, Resident, ResidentStatus } from "@/core/types";
import { PATHS } from "@/lib/paths";

const TONE: Record<ResidentStatus, Tone> = { imported: "gray", invited: "yellow", active: "green", moved_out: "gray" };

function ResidentDialog({ resident, onClose }: { resident?: Resident; onClose: () => void }) {
  const { t, state, send } = useApp();
  const homes = [...state.homes].sort((a, b) => addressOf(a).localeCompare(addressOf(b), undefined, { numeric: true }));
  return (
    <FormDialog
      title={t(resident ? "res.edit" : "res.add")} text={t("res.formText")} onClose={onClose} disabled={!homes.length}
      onSave={async (v) => {
        const saved = await send({ type: "resident.save", resident: { id: resident?.id, name: v("name"), email: v("email"), phone: v("phone"), homeId: v("homeId"), leaseStart: v("leaseStart"), lang: v("lang") as Lang } });
        if (saved) toast.success(t("common.saved"));
        return saved;
      }}
    >
      {!homes.length && <p role="alert" className="text-sm text-destructive">{t("res.noHomes")}</p>}
      <Field id="name" label={t("common.name")}><Input id="name" name="name" required maxLength={120} defaultValue={resident?.name} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="email" label={t("common.email")}><Input id="email" name="email" type="email" required maxLength={120} defaultValue={resident?.email} /></Field>
        <Field id="phone" label={`${t("common.phone")} (${t("common.optional")})`}><Input id="phone" name="phone" type="tel" maxLength={30} defaultValue={resident?.phone} /></Field>
        <Field id="homeId" label={t("col.home")}><Choice id="homeId" initial={resident?.homeId} options={homes.map((h) => [h.id, addressOf(h)])} /></Field>
        <Field id="leaseStart" label={t("res.lease")}><Input id="leaseStart" name="leaseStart" type="date" required defaultValue={resident?.leaseStart.slice(0, 10)} /></Field>
        <Field id="lang" label={t("profile.language")}><Choice id="lang" initial={resident?.lang} options={LANGS.map((l) => [l.id, l.label])} /></Field>
      </div>
    </FormDialog>
  );
}

/** Shows what is still open before someone leaves. */
function MoveOutDialog({ resident, onClose }: { resident: Resident; onClose: () => void }) {
  const { t, state, send, money, date, today } = useApp();
  const [on, setOn] = useState(today);
  const visits = state.tickets.filter((x) => x.residentId === resident.id && x.trade && x.status !== "closed").length;
  const owed = invoicesOf(state, resident.id).reduce((sum, i) => sum + Math.max(0, balanceOf(i)), 0);
  const lease = state.leases.filter((l) => rentersOf(l).includes(resident.id)).at(-1);
  // With others on the lease it goes on, and so does the deposit.
  const others = lease && leaseStatus(lease, today) !== "ended" ? rentersOf(lease).filter((id) => id !== resident.id).map((id) => state.residents.find((r) => r.id === id)?.name).join(", ") : "";
  const deposit = others ? 0 : (lease?.depositCents ?? 0);
  const notes = [visits > 0 && t("out.visits", { n: visits }), owed > 0 && t("out.owed", { amount: money(owed) }), others && t("out.others", { names: others }), deposit > 0 && t("out.deposit", { amount: money(deposit) })].filter(Boolean);
  return (
    <FormDialog
      title={t("res.moveOutTitle", { name: resident.name })} text={on > today ? t("out.later", { date: date(on) }) : t("res.moveOutText")} confirm={t(on > today ? "out.plan" : "res.moveOut")} onClose={onClose}
      onSave={async () => {
        const saved = await send({ type: "resident.moveOut", residentId: resident.id, on });
        if (saved) toast.success(on > today ? t("out.planned", { date: date(on) }) : t("common.saved"));
        return saved;
      }}
    >
      <Field id="on" label={t("out.date")}><Input id="on" type="date" required min={today} value={on} onChange={(e) => setOn(e.target.value || today)} /></Field>
      {notes.length > 0 && <ul className="list-disc space-y-1 rounded-lg bg-accent p-3 pl-7 text-sm text-accent-foreground">{notes.map((n) => <li key={String(n)}>{n}</li>)}</ul>}
    </FormDialog>
  );
}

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
    .filter((r) => { const h = homeOf(r); return `${r.name} ${r.email} ${h ? addressOf(h) : ""}`.toLowerCase().includes(query.trim().toLowerCase()); })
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
        <StatCard title={t("res.active")} value={current.filter((r) => r.status === "active").length} sub={t("res.activeSub")} icon={UserCheck} tone="text-green-500" />
        <StatCard title={t("res.pending")} value={current.filter((r) => r.status !== "active").length} sub={t("res.pendingSub")} icon={UserPlus} tone="text-yellow-500" />
      </div>
      <Card>
        <CardHeader className="flex flex-wrap items-center gap-3"><SearchInput value={query} onChange={setQuery} label={t("res.search")} />{waiting.length > 1 && (session?.mode === "demo" || session?.mail) && <Button variant="outline" disabled={busy} onClick={inviteAll}><Mail />{t("res.inviteAll")} ({waiting.length})</Button>}</CardHeader>
        <CardContent className="px-3 md:px-6">
          {list.length === 0 ? <Empty>{t(query ? "common.noResults" : "res.empty")}</Empty> : (
            <Table className="stack">
              <TableHeader><TableRow><TableHead>{t("common.name")}</TableHead><TableHead className="hidden md:table-cell">{t("col.home")}</TableHead><TableHead className="hidden lg:table-cell">{t("res.lease")}</TableHead><TableHead>{t("common.status")}</TableHead><TableHead className="text-right">{t("common.actions")}</TableHead></TableRow></TableHeader>
              <TableBody>
                {shown.map((r) => {
                  const h = homeOf(r);
                  return (
                    <TableRow key={r.id}>
                      <TableCell className="whitespace-normal"><p className="font-medium">{r.name}</p><p className="hidden text-sm break-all text-muted-foreground sm:block">{r.email}</p></TableCell>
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
