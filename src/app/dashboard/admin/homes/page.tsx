"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useApp } from "@/client/app";
import { AddressDialog } from "@/components/address-dialog";
import { Empty, PageHeader, SearchInput, Tag, useMore } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { addressOf, isOpen } from "@/core/text";
import { adminHomePath } from "@/lib/paths";

export default function HomesPage() {
  const { t, state } = useApp();
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const list = state.homes
    .map((h) => ({ h, owner: state.owners.find((o) => o.id === h.ownerId)?.name, people: state.residents.filter((r) => r.homeId === h.id && r.status !== "moved_out"), open: state.tickets.filter((x) => x.homeId === h.id && isOpen(x)).length }))
    .filter(({ h, people, owner }) => `${owner ?? ""} ${addressOf(h)} ${h.postalCode} ${h.city} ${people.map((p) => p.name).join(" ")}`.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => addressOf(a.h).localeCompare(addressOf(b.h), undefined, { numeric: true }));
  const { shown, more } = useMore(list);
  return (
    <div className="space-y-6">
      <PageHeader title={t("homes.title")} subtitle={t("homes.subtitle")}><Button onClick={() => setAdding(true)}><Plus />{t("homes.add")}</Button></PageHeader>
      <Card>
        <CardHeader><SearchInput value={query} onChange={setQuery} label={t("homes.search")} /></CardHeader>
        <CardContent className="px-3 md:px-6">
          {list.length === 0 ? <Empty>{t(query ? "common.noResults" : "homes.empty")}</Empty> : (
            <Table className="stack">
              <TableHeader><TableRow><TableHead>{t("common.address")}</TableHead><TableHead>{t("col.resident")}</TableHead><TableHead className="hidden sm:table-cell">{t("homes.openRepairs")}</TableHead><TableHead className="hidden md:table-cell">{t("own.column")}</TableHead><TableHead className="hidden lg:table-cell">{t("plan.title")}</TableHead></TableRow></TableHeader>
              <TableBody>
                {shown.map(({ h, people, open, owner }) => (
                  <TableRow key={h.id} className="relative">
                    <TableCell className="whitespace-normal"><Link href={adminHomePath(h.id)} className="font-medium after:absolute after:inset-0">{addressOf(h)}</Link><div className="text-sm text-muted-foreground">{h.postalCode} {h.city}</div></TableCell>
                    <TableCell className="whitespace-normal">{people.length ? people.map((p) => p.name).join(", ") : <span className="text-muted-foreground">{t("homes.vacant")}</span>}</TableCell>
                    <TableCell className="hidden sm:table-cell">{open > 0 ? <Tag tone="blue">{open}</Tag> : 0}</TableCell>
                    <TableCell className="hidden md:table-cell">{owner ?? state.settings.orgName}</TableCell>
                    <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">{t(h.planImage ? "homes.plan" : "homes.default")}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {more}
        </CardContent>
      </Card>
      {adding && <AddressDialog onClose={() => setAdding(false)} />}
    </div>
  );
}
