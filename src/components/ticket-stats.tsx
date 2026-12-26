"use client";

import { CircleCheck, Clock, MessageSquare, TrendingUp } from "lucide-react";
import { useApp } from "@/client/app";
import { StatCard } from "@/components/bits";
import { phaseOf } from "@/core/text";
import type { Ticket } from "@/core/types";

export function TicketStats({ tickets, subs }: { tickets: Ticket[]; subs: { total: string; open: string; progress: string; closed: string } }) {
  const { t } = useApp();
  const count = (p: string) => tickets.filter((x) => phaseOf(x) === p).length;
  return (
    <div className="grid grid-cols-2 gap-4 max-md:gap-2 @4xl/main:grid-cols-4">
      <StatCard title={t("tickets.total")} value={tickets.length} sub={subs.total} icon={MessageSquare} />
      <StatCard title={t("phase.open")} value={count("open")} sub={subs.open} icon={Clock} tone="text-blue-500" />
      <StatCard title={t("phase.in_progress")} value={count("in_progress")} sub={subs.progress} icon={TrendingUp} tone="text-yellow-500" />
      <StatCard title={t("phase.closed")} value={count("closed")} sub={subs.closed} icon={CircleCheck} tone="text-green-500" />
    </div>
  );
}
