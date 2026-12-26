"use client";

import { Archive, ArchiveRestore, Copy, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/client/app";
import { AppError, call } from "@/client/backends";
import { Empty, Field, PageHeader, SearchInput, Tag } from "@/components/bits";
import { TRADES } from "@/components/log-repair";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ratingOf } from "@/core/text";
import type { Contractor, Trade } from "@/core/types";

function ContractorDialog({ contractor, onClose }: { contractor?: Contractor; onClose: () => void }) {
  const { t, send, busy } = useApp();
  const [trades, setTrades] = useState<Trade[]>(contractor?.trades ?? []);
  const [gas, setGas] = useState(contractor?.gasCertified ?? false);
  const [clock, setClock] = useState(contractor?.roundTheClock ?? false);
  const check = (id: string, label: string, checked: boolean, onChange: (v: boolean) => void) => (
    <label key={id} className="flex min-h-9 max-lg:min-h-11 items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-primary" checked={checked} onChange={(e) => onChange(e.target.checked)} />{label}</label>
  );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            if (await send({ type: "contractor.save", contractor: { id: contractor?.id, name: String(f.get("name")), email: String(f.get("email")), phone: String(f.get("phone")), hourlyRate: Number(f.get("rate")), trades, gasCertified: gas, gasUntil: String(f.get("gasUntil") ?? "") || undefined, roundTheClock: clock } })) { toast.success(t("common.saved")); onClose(); }
          }}
        >
          <DialogHeader><DialogTitle>{t(contractor ? "con.editTitle" : "con.add")}</DialogTitle><DialogDescription>{t("con.formText")}</DialogDescription></DialogHeader>
          <Field id="name" label={t("common.name")}><Input id="name" name="name" required maxLength={80} defaultValue={contractor?.name} /></Field>
          <div className="grid gap-4 sm:grid-cols-2"><Field id="email" label={`${t("common.email")} (${t("common.optional")})`}><Input id="email" name="email" type="email" maxLength={120} defaultValue={contractor?.email} /></Field><Field id="phone" label={`${t("common.phone")} (${t("common.optional")})`}><Input id="phone" name="phone" type="tel" maxLength={30} defaultValue={contractor?.phone} /></Field></div>
          <Field id="rate" label={`${t("con.rate")} (€)`}><Input id="rate" name="rate" type="number" min={1} max={500} required defaultValue={contractor?.hourlyRate} /></Field>
          <fieldset><legend className="mb-1 text-sm font-medium">{t("con.specialties")}</legend><div className="grid grid-cols-2">{TRADES.map((x) => check(x, t(`trade.${x}`), trades.includes(x), (v) => setTrades(v ? [...trades, x] : trades.filter((y) => y !== x))))}</div></fieldset>
          <fieldset><legend className="mb-1 text-sm font-medium">{t("con.certs")}</legend>{check("gas", t("con.gas"), gas, setGas)}{check("clock", t("con.clockLong"), clock, setClock)}</fieldset>
          {gas && <Field id="gasUntil" label={`${t("con.gasUntil")} (${t("common.optional")})`}><Input id="gasUntil" name="gasUntil" type="date" defaultValue={contractor?.gasUntil} /></Field>}
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>{t("common.cancel")}</Button><Button type="submit" disabled={busy || !trades.length}>{t("common.save")}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function ContractorsPage() {
  const { t, state, send, busy, session, today } = useApp();
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Contractor | "new">();
  const list = state.contractors
    .filter((c) => `${c.name} ${c.trades.map((x) => t(`trade.${x}`)).join(" ")}`.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => Number(a.archived) - Number(b.archived) || a.name.localeCompare(b.name));
  const copyLink = async (c: Contractor) => {
    try {
      const { url, mailed } = await call<{ url: string; mailed: boolean }>("/api/invitations", { method: "POST", body: JSON.stringify({ role: "contractor", personId: c.id }) });
      await navigator.clipboard.writeText(url);
      toast.success(mailed ? t("res.mailed", { email: c.email ?? "" }) : t("res.copied"));
    } catch (e) {
      toast.error(t(e instanceof AppError ? e.key : "error.unknown"));
    }
  };
  return (
    <div className="space-y-6">
      <PageHeader title={t("con.title")} subtitle={t("con.subtitle")}><Button onClick={() => setEditing("new")}><Plus />{t("con.add")}</Button></PageHeader>
      <Card>
        <CardHeader><SearchInput value={query} onChange={setQuery} label={t("con.search")} /></CardHeader>
        <CardContent className="px-3 md:px-6">
          {list.length === 0 ? <Empty>{t(query ? "common.noResults" : "con.empty")}</Empty> : (
            <Table className="stack">
              <TableHeader><TableRow><TableHead>{t("common.name")}</TableHead><TableHead className="hidden md:table-cell">{t("con.specialties")}</TableHead><TableHead className="hidden sm:table-cell">{t("con.rate")}</TableHead><TableHead>{t("con.rating")}</TableHead><TableHead className="hidden lg:table-cell">{t("con.fixed")}</TableHead><TableHead className="text-right">{t("common.actions")}</TableHead></TableRow></TableHeader>
              <TableBody>
                {list.map((c) => {
                  const rating = ratingOf(c);
                  return (
                    <TableRow key={c.id} className={c.archived ? "opacity-70" : ""}>
                      <TableCell className="whitespace-normal"><p className="font-medium">{c.name}</p>{(c.phone || c.email) && <p className="text-sm break-words text-muted-foreground">{[c.phone, c.email].filter(Boolean).join(" · ")}</p>}<span className="mt-1 flex flex-wrap gap-1">{c.gasCertified && (c.gasUntil && c.gasUntil < today ? <Tag tone="red">{t("con.gasExpired")}</Tag> : <Tag tone="green">{t("con.gas")}</Tag>)}{c.roundTheClock && <Tag tone="blue">{t("con.clock")}</Tag>}{c.archived && <Tag tone="gray">{t("why.archived")}</Tag>}</span></TableCell>
                      <TableCell className="hidden md:table-cell"><div className="flex flex-wrap gap-1">{c.trades.map((x) => <Badge key={x} variant="secondary">{t(`trade.${x}`)}</Badge>)}</div></TableCell>
                      <TableCell className="hidden tabular-nums sm:table-cell">€{c.hourlyRate}</TableCell>
                      <TableCell>{rating ? <span className="whitespace-nowrap"><span aria-hidden className="text-yellow-500">★</span> {rating.toFixed(1)}</span> : t("con.noRating")}</TableCell>
                      <TableCell className="hidden lg:table-cell">{c.visits ? `${Math.round((c.firstTimeFixes / c.visits) * 100)}%` : "–"}<span className="ml-1 text-sm text-muted-foreground">({c.visits})</span></TableCell>
                      <TableCell>
                        <div className="flex gap-2 sm:justify-end">
                          {session?.mode === "live" && !c.archived && <Button size="sm" variant="outline" aria-label={`${t("res.copy")}: ${c.name}`} onClick={() => copyLink(c)}><Copy /></Button>}
                          <Button size="sm" variant="outline" aria-label={`${t("common.edit")}: ${c.name}`} onClick={() => setEditing(c)}><Pencil /></Button>
                          <Button size="sm" variant="outline" disabled={busy} aria-label={`${t(c.archived ? "con.restore" : "con.archive")}: ${c.name}`} onClick={async () => { if (await send({ type: "contractor.archive", contractorId: c.id, archived: !c.archived }) && !c.archived) toast.success(t("con.archivedOk")); }}>{c.archived ? <ArchiveRestore /> : <Archive />}</Button>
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
      {editing && <ContractorDialog contractor={editing === "new" ? undefined : editing} onClose={() => setEditing(undefined)} />}
    </div>
  );
}
