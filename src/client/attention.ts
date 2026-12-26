import { overview } from "@/core/overview";
import type { Actor, State } from "@/core/types";
import type { Key } from "@/i18n/catalog";
import { navFor } from "@/components/nav";
import { PATHS } from "@/lib/paths";

export type Waiting = { key: Key; n: number; href: string; urgent: boolean };

/** What waits for this person, most urgent first. The bell and the overview show the same list. */
export function attention(state: State, actor: Actor, today: string): Waiting[] {
  if (actor.role !== "manager")
    return navFor(state, actor).flatMap((g) => g.items).map((i) => ({ key: i.key, n: i.count?.(state, actor) ?? 0, href: i.url, urgent: false })).filter((w) => w.n > 0);
  const o = overview(state, today, new Date().toISOString());
  const admin = PATHS.admin;
  const all: [Key, number, string][] = [
    ["over.emergencies", o.emergencies, admin.tickets], ["over.approvals", o.approvals, admin.tickets], ["over.renterQuestions", o.questions, admin.tickets], ["over.unanswered", o.unanswered, admin.tickets], ["over.stalled", o.stalled, admin.tickets], ["over.questions", o.invoiceQuestions, admin.invoices], ["over.late", o.money.late, admin.invoices],
    ["over.requests", o.requests, admin.requests], ["over.bills", o.bills, admin.invoices], ["over.unpaidBills", o.unpaidBills, admin.invoices], ["over.tasks", o.tasks, admin.tasks], ["over.statements", o.statements, admin.owners], ["over.withoutLease", o.withoutLease, admin.leases], ["over.ending", o.ending, admin.leases], ["over.inspections", o.inspections, admin.inspections], ["over.certificates", o.certificates, admin.contractors], ["over.expiring", o.expiring, admin.documents], ["over.refunds", o.refunds, admin.invoices],
  ];
  return all.filter(([, n]) => n > 0).map(([key, n, href]) => ({ key, n, href, urgent: key === "over.emergencies" || key === "over.late" }));
}
