"use client";

import Link from "next/link";
import { useState } from "react";
import { useApp } from "@/client/app";
import { Empty, PageHeader, SearchInput, Tag } from "@/components/bits";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { addressOf, isOpen } from "@/core/text";
import { adminHomePath } from "@/lib/paths";

export default function HomesPage() {
  const { t, state } = useApp();
  const [query, setQuery] = useState("");
  const list = state.homes
    .map((h) => ({ h, people: state.residents.filter((r) => r.homeId === h.id && r.status !== "moved_out"), open: state.tickets.filter((x) => x.homeId === h.id && isOpen(x)).length }))
    .filter(({ h, people }) => `${addressOf(h)} ${h.postalCode} ${h.city} ${people.map((p) => p.name).join(" ")}`.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => addressOf(a.h).localeCompare(addressOf(b.h), undefined, { numeric: true }));
  return (
    <div className="space-y-6">
      <PageHeader title={t("homes.title")} subtitle={t("homes.subtitle")} />
      <Card>
        <CardHeader><SearchInput value={query} onChange={setQuery} label={t("homes.search")} /></CardHeader>
        <CardContent className="px-3 md:px-6">
          {list.length === 0 ? <Empty>{t("common.noResults")}</Empty> : (
            <Table>
              <TableHeader><TableRow><TableHead>{t("common.address")}</TableHead><TableHead>{t("col.resident")}</TableHead><TableHead className="hidden sm:table-cell">{t("homes.openRepairs")}</TableHead><TableHead className="hidden md:table-cell">{t("plan.title")}</TableHead></TableRow></TableHeader>
              <TableBody>
                {list.map(({ h, people, open }) => (
                  <TableRow key={h.id} className="relative">
                    <TableCell className="whitespace-normal"><Link href={adminHomePath(h.id)} className="font-medium after:absolute after:inset-0">{addressOf(h)}</Link><div className="text-sm text-muted-foreground">{h.postalCode} {h.city}</div></TableCell>
                    <TableCell className="whitespace-normal">{people.length ? people.map((p) => p.name).join(", ") : <span className="text-muted-foreground">{t("homes.vacant")}</span>}</TableCell>
                    <TableCell className="hidden sm:table-cell">{open > 0 ? <Tag tone="blue">{open}</Tag> : 0}</TableCell>
                    <TableCell className="hidden text-sm text-muted-foreground md:table-cell">{t(h.planImage ? "homes.plan" : "homes.default")}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
