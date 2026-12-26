import type { Lang, Role } from "@/core/types";

export const PATHS = {
  /** Choose a role in the demo, or sign in. */
  start: "/demo",
  tenant: "/dashboard",
  chat: "/dashboard/chat",
  tickets: "/dashboard/tickets",
  myHome: "/dashboard/home",
  invoices: "/dashboard/invoices",
  documents: "/dashboard/documents",
  profile: "/dashboard/profile",
  faq: "/dashboard/faq",
  contact: "/dashboard/contact",
  about: "/dashboard/about",
  jobs: "/dashboard/jobs",
  owner: "/dashboard/owner",
  onboarding: "/onboarding",
  admin: {
    overview: "/dashboard/admin",
    owners: "/dashboard/admin/owners",
    tasks: "/dashboard/admin/tasks",
    tickets: "/dashboard/admin/tickets",
    residents: "/dashboard/admin/residents",
    homes: "/dashboard/admin/homes",
    contractors: "/dashboard/admin/contractors",
    leases: "/dashboard/admin/leases",
    invoices: "/dashboard/admin/invoices",
    documents: "/dashboard/admin/documents",
    inspections: "/dashboard/admin/inspections",
    requests: "/dashboard/admin/contact-requests",
    knowledge: "/dashboard/admin/knowledge",
    settings: "/dashboard/admin/settings",
    team: "/dashboard/admin/settings/team",
    integrations: "/dashboard/admin/settings/integrations",
    appearance: "/dashboard/admin/settings/appearance",
  },
} as const;

export const REPO = "https://github.com/OpenPropertyManager/open-property-manager";

export const chatPath = (id: string) => `${PATHS.chat}?ticket=${encodeURIComponent(id)}`;
export const adminTicketPath = (id: string) => `${PATHS.admin.tickets}/view?id=${encodeURIComponent(id)}`;
export const adminHomePath = (id: string) => `${PATHS.admin.homes}/view?id=${encodeURIComponent(id)}`;
export const adminResidentPath = (id: string) => `${PATHS.admin.residents}/view?id=${encodeURIComponent(id)}`;
/** The invoice list, already searched. */
export const adminInvoicesFor = (query: string) => `${PATHS.admin.invoices}?q=${encodeURIComponent(query)}`;
/** One invoice, to read or print for a renter without an account. */
export const adminInvoicePath = (id: string) => `${PATHS.admin.invoices}/view?id=${encodeURIComponent(id)}`;
export const invoicePath = (id: string) => `${PATHS.invoices}/view?id=${encodeURIComponent(id)}`;
export const payPath = (id: string) => `${PATHS.invoices}/pay?id=${encodeURIComponent(id)}`;
export const documentPath = (role: Role, id: string) => `${role === "manager" ? PATHS.admin.documents : PATHS.documents}/view?id=${encodeURIComponent(id)}`;
export const inspectionPath = (role: Role, id: string) => `${role === "manager" ? `${PATHS.admin.inspections}/view` : `${PATHS.documents}/inspection`}?id=${encodeURIComponent(id)}`;
export const servicePath = (id: string) => `${PATHS.documents}/service?id=${encodeURIComponent(id)}`;
export const statementPath = (role: Role, id: string) => `${role === "owner" ? PATHS.owner : PATHS.admin.owners}/statement?id=${encodeURIComponent(id)}`;
export const HOME_OF: Record<Role, string> = { tenant: PATHS.tenant, manager: PATHS.admin.overview, contractor: PATHS.jobs, owner: PATHS.owner };

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
/** Files that come with the sample data, in public/samples. */
export const samplePath = (name: string) => `${BASE}/samples/${name}`;
/** Where a photo or floor plan is. The sample data names its pictures, such as "sample:tap.jpg". */
export const pictureUrl = (src: string, lang: Lang) => (/^sample:[\w.-]+$/.test(src) ? samplePath(src.slice(7).replace(".png", `-${lang}.png`)) : src);

/** Pages that belong to one role. Data access is enforced by the core, not here. */
export function roleOf(path: string): Role | null {
  if (path.startsWith("/dashboard/admin")) return "manager";
  if (path.startsWith(PATHS.jobs)) return "contractor";
  if (path.startsWith(PATHS.owner)) return "owner";
  if (path === PATHS.about) return null;
  return "tenant";
}
