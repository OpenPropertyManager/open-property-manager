"use client";

import { useApp } from "@/client/app";
import { Tag } from "@/components/bits";
import { balanceOf, isOverdue, paidCents } from "@/core/rent";
import type { Invoice } from "@/core/types";

export function InvoiceBadge({ invoice }: { invoice: Invoice }) {
  const { t } = useApp();
  if (isOverdue(invoice, new Date().toISOString().slice(0, 10))) return <Tag tone="red">{t("invStatus.overdue")}</Tag>;
  if (invoice.status === "open" && paidCents(invoice) > 0) return <Tag tone="yellow">{t("invStatus.partial")}</Tag>;
  if (balanceOf(invoice) < 0) return <Tag tone="yellow">{t("invStatus.over")}</Tag>;
  return <Tag tone={({ open: "blue", paid: "green", disputed: "yellow", cancelled: "gray" } as const)[invoice.status]}>{t(`invStatus.${invoice.status}`)}</Tag>;
}
