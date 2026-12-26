import { BookOpen, CircleHelp, CircleUser, ClipboardCheck, FileText, FolderOpen, HandCoins, Home, Info, KeyRound, LayoutDashboard, ListChecks, Mail, MapPin, Palette, Plug, Receipt, Settings, SlidersHorizontal, Ticket, UserCog, Users, Wrench, type LucideIcon } from "lucide-react";
import { toSign, waitingFor } from "@/client/next-step";
import type { Actor, Role, State } from "@/core/types";
import type { Key } from "@/i18n/catalog";
import { PATHS } from "@/lib/paths";

export type Item = { key: Key; /** For the tab bar, where there is little room. */ short?: Key; url: string; icon: LucideIcon; /** Still there after moving out. */ stays?: boolean; /** Pages below it, shown while you are there. */ sub?: Item[]; count?: (state: State, actor: Actor) => number };
export const NAV: Record<Role, { label?: Key; items: Item[] }[]> = {
  tenant: [
    { items: [
      { key: "nav.dashboard", short: "nav.start", url: PATHS.tenant, icon: Home },
      { key: "nav.tickets", url: PATHS.tickets, icon: Ticket, count: waitingFor },
      { key: "nav.home", url: PATHS.myHome, icon: MapPin },
      { key: "nav.invoices", url: PATHS.invoices, icon: Receipt, stays: true },
      { key: "nav.documents", url: PATHS.documents, icon: FolderOpen, stays: true, count: (s, a) => toSign(s, a.id) },
      { key: "nav.profile", url: PATHS.profile, icon: CircleUser },
    ] },
    { label: "nav.information", items: [
      { key: "nav.faq", url: PATHS.faq, icon: CircleHelp },
      { key: "nav.contact", url: PATHS.contact, icon: Mail, stays: true },
      { key: "nav.about", url: PATHS.about, icon: FileText },
    ] },
  ],
  manager: [
    { items: [{ key: "nav.overview", url: PATHS.admin.overview, icon: LayoutDashboard }] },
    { label: "nav.repairs", items: [
      { key: "nav.adminTickets", url: PATHS.admin.tickets, icon: Ticket, count: waitingFor },
      { key: "nav.contractors", url: PATHS.admin.contractors, icon: Wrench },
      { key: "nav.inspections", url: PATHS.admin.inspections, icon: ClipboardCheck },
      { key: "nav.tasks", url: PATHS.admin.tasks, icon: ListChecks },
    ] },
    { label: "nav.people", items: [
      { key: "nav.residents", url: PATHS.admin.residents, icon: Users },
      { key: "nav.homes", url: PATHS.admin.homes, icon: MapPin },
      { key: "nav.leases", url: PATHS.admin.leases, icon: KeyRound },
      { key: "nav.owners", url: PATHS.admin.owners, icon: HandCoins },
    ] },
    { label: "nav.money", items: [{ key: "nav.adminInvoices", url: PATHS.admin.invoices, icon: Receipt }] },
    { label: "nav.office", items: [
      { key: "nav.documents", url: PATHS.admin.documents, icon: FolderOpen },
      { key: "nav.requests", url: PATHS.admin.requests, icon: Mail },
      { key: "nav.knowledge", url: PATHS.admin.knowledge, icon: BookOpen },
    ] },
    { label: "nav.system", items: [
      { key: "nav.settings", url: PATHS.admin.settings, icon: Settings, sub: [
        { key: "nav.general", url: PATHS.admin.settings, icon: SlidersHorizontal },
        { key: "nav.team", url: PATHS.admin.team, icon: UserCog },
        { key: "nav.integrations", url: PATHS.admin.integrations, icon: Plug },
        { key: "nav.appearance", url: PATHS.admin.appearance, icon: Palette },
      ] },
      { key: "nav.about", url: PATHS.about, icon: Info },
    ] },
  ],
  owner: [
    { items: [{ key: "nav.myHomes", url: PATHS.owner, icon: Home }] },
    { label: "nav.information", items: [{ key: "nav.about", url: PATHS.about, icon: Info }] },
  ],
  contractor: [
    { items: [{ key: "nav.jobs", url: PATHS.jobs, icon: Wrench, count: waitingFor }] },
    { label: "nav.information", items: [{ key: "nav.about", url: PATHS.about, icon: Info }] },
  ],
};

/** Someone who moved out only sees what is left to settle. */
export const hasLeft = (state: State, actor: Actor) => actor.role === "tenant" && state.residents.find((r) => r.id === actor.id)?.status === "moved_out";
export const navFor = (state: State, actor: Actor) => (hasLeft(state, actor) ? NAV.tenant.map((g) => ({ ...g, items: g.items.filter((i) => i.stays) })) : NAV[actor.role]);

/** What fits under a thumb. Everything else is behind "More". */
export const TABS: Record<Role, string[]> = {
  tenant: [PATHS.tenant, PATHS.tickets, PATHS.invoices, PATHS.documents],
  manager: [PATHS.admin.overview, PATHS.admin.tickets, PATHS.admin.residents, PATHS.admin.invoices],
  owner: [PATHS.owner, PATHS.about],
  contractor: [PATHS.jobs, PATHS.about],
};

export const isHere = (url: string, path: string) => (url === PATHS.tenant || url === PATHS.admin.overview ? path === url : path.startsWith(url) || (url === PATHS.tickets && path === PATHS.chat));
