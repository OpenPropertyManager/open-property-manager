import type { Key } from "@/i18n/catalog";

/**
 * Domain types. Nothing in src/core knows about React, a database, a cloud
 * provider or a language model.
 */

export type Lang = "en" | "nl" | "tr";

/** A translatable message: a catalog key plus values. Rendered in the reader's language. */
export type Msg = { k: Key; p?: Record<string, Text | number> };
/** Free text typed by a person (or a model), or a translatable message. */
export type Text = string | Msg;

export type Role = "tenant" | "manager" | "contractor";
export type Actor = { role: Role; id: string };

export type Trade = "plumbing" | "heating" | "electrical" | "locks" | "general";
export type Urgency = "emergency" | "urgent" | "routine";
export type Point = { x: number; y: number }; // kilometres on the city map

export type Settings = { orgName: string; email: string; phone: string; address: string };

/** Floor plan units: a plan is 100 wide and 70 high. */
export type Room = { id: string; name: Text; x: number; y: number; w: number; h: number };
export type Asset = { id: string; name: Text; detail: Text; roomId: string };
export type Home = {
  id: string;
  street: string;
  number: string;
  postalCode: string;
  city: string;
  at: Point;
  rooms: Room[];
  assets: Asset[];
  /** Uploaded floor plan, stored as a small JPEG, PNG or WebP data URL. */
  planImage?: string;
};

export type ResidentStatus = "imported" | "invited" | "active" | "moved_out";
export type Resident = {
  id: string;
  name: string;
  email: string;
  phone: string;
  homeId: string;
  status: ResidentStatus;
  leaseStart: string;
  lang: Lang;
  contactBy: "email" | "phone";
};

export type Slot = { id: string; day: number; part: "am" | "pm" | "now" };
export type PlannedVisit = { day: number; at: Point; label: Text };

export type Contractor = {
  id: string;
  name: string;
  trades: Trade[];
  gasCertified: boolean;
  roundTheClock: boolean;
  base: Point;
  hourlyRate: number;
  planned: PlannedVisit[];
  freeSlots: string[];
  /** Verified outcomes: visits, and how many needed no return visit. */
  visits: number;
  firstTimeFixes: number;
  ratingSum: number;
  ratingCount: number;
  archived: boolean;
};

export type TicketStatus =
  | "intake"
  | "awaiting_approval"
  | "offered"
  | "accepted"
  | "awaiting_tenant"
  | "closed";

export type TicketEvent = { at: string; by: Role | "agent" | "system"; text: Text };

export type Message = {
  id: number;
  at: string;
  from: "tenant" | "agent" | "manager";
  text: Text;
  tone?: "danger" | "update";
  steps?: Text[];
  photo?: string;
};

/** `value` is what the tenant is taken to have said; the label is its translation. */
export type QuickReply = Msg | string;

/** What the agent has collected so far. Nothing is sent until the tenant confirms it. */
export type RepairDraft = {
  kind: "repair";
  topic: string;
  title: Text;
  description: string;
  trade: Trade;
  urgency: Urgency;
  why: Text;
  needsGasCertificate: boolean;
  roomId?: string;
  severityAsked?: boolean;
  ready: boolean;
};
export type DisputeDraft = { kind: "dispute"; invoiceId: string; reason: string; ready: boolean };
export type Draft = RepairDraft | DisputeDraft;

export type Ticket = {
  id: string;
  residentId: string;
  homeId: string;
  title: Text;
  description: Text;
  roomId?: string;
  trade?: Trade;
  urgency: Urgency;
  why?: Text;
  needsGasCertificate: boolean;
  estimate?: [number, number];
  status: TicketStatus;
  acknowledged: boolean;
  /** A person took over the conversation; the agent stays quiet, safety rules do not. */
  human: boolean;
  invoiceId?: string;
  contractorId?: string;
  slotId?: string;
  /** The day of the booked visit, YYYY-MM-DD. */
  visitOn?: string;
  declinedBy: string[];
  completionNote?: Text;
  reopened: number;
  rating?: number;
  messages: Message[];
  quickReplies: QuickReply[];
  draft: Draft | null;
  events: TicketEvent[];
  createdAt: string;
  updatedAt: string;
};

export type Lease = {
  id: string;
  residentId: string;
  homeId: string;
  start: string;
  /** The last day. Empty while the lease has no end date. */
  end: string;
  rentCents: number;
  serviceCents: number;
  depositCents: number;
  /** Rent is due on this day of the month, 1 to 28. */
  dueDay: number;
};

/** Money that arrived. `bankId` marks a line of a bank statement, so importing it again changes nothing. */
export type Payment = { id: string; cents: number; on: string; reference: string; bankId?: string };
export type PaymentRow = Omit<Payment, "id"> & { invoiceId: string };

export type InvoiceLine = { label: Text; cents: number };
export type Invoice = {
  id: string;
  residentId: string;
  month: string; // YYYY-MM
  due: string;
  lines: InvoiceLine[];
  status: "open" | "paid" | "disputed";
  dispute?: { reason: Text; at: string; answer?: string; outcome?: "corrected" | "upheld" };
  remindedAt: string[];
  /** Set when it came from the monthly rent run. */
  leaseId?: string;
  payments?: Payment[];
};

export type Bill = {
  id: string;
  contractorId: string;
  ticketId: string;
  reference: string;
  cents: number;
  status: "review" | "approved" | "rejected";
  at: string;
};

export type Entry = { id: string; category: Text; question: Text; answer: Text; keywords: string[] };
export type ContactRequest = { id: string; residentId: string; message: Text; at: string; resolved: boolean };

export type State = {
  version: number;
  seq: number;
  settings: Settings;
  homes: Home[];
  residents: Resident[];
  contractors: Contractor[];
  tickets: Ticket[];
  leases: Lease[];
  invoices: Invoice[];
  bills: Bill[];
  entries: Entry[];
  requests: ContactRequest[];
};

export type ImportRow = {
  name: string;
  email: string;
  phone: string;
  street: string;
  number: string;
  postalCode: string;
  city: string;
  leaseStart: string;
  /** Optional: with a rent, the import also creates the lease. */
  rentCents?: number;
  serviceCents?: number;
};

export type Said = { text: string; choice?: string; photo?: string };

export type Command =
  // tenant
  | ({ type: "ticket.start"; invoiceId?: string } & Said)
  | ({ type: "ticket.say"; ticketId: string } & Said)
  | { type: "ticket.submit"; ticketId: string }
  | { type: "ticket.discard"; ticketId: string }
  | { type: "ticket.verify"; ticketId: string; solved: boolean; rating?: number }
  | { type: "profile.save"; phone: string; lang: Lang; contactBy: "email" | "phone" }
  | { type: "onboarding.complete"; phone: string; lang: Lang; contactBy: "email" | "phone" }
  | { type: "request.send"; message: string }
  // manager
  | { type: "ticket.acknowledge"; ticketId: string }
  | { type: "ticket.offer"; ticketId: string; contractorId: string }
  | { type: "ticket.withdraw"; ticketId: string }
  | { type: "ticket.urgency"; ticketId: string; urgency: Urgency }
  | { type: "ticket.reply"; ticketId: string; text: string }
  | { type: "ticket.handback"; ticketId: string }
  | { type: "ticket.close"; ticketId: string; reason: string }
  | { type: "residents.import"; rows: ImportRow[] }
  | { type: "resident.invite"; residentId: string }
  | { type: "resident.moveOut"; residentId: string }
  | { type: "home.save"; home: Pick<Home, "id" | "street" | "number" | "postalCode" | "city"> }
  | { type: "home.plan"; homeId: string; image: string | null }
  | { type: "asset.save"; homeId: string; asset: { id?: string; name: string; detail: string; roomId: string } }
  | { type: "asset.remove"; homeId: string; assetId: string }
  | { type: "contractor.save"; contractor: Pick<Contractor, "name" | "trades" | "gasCertified" | "roundTheClock" | "hourlyRate"> & { id?: string } }
  | { type: "contractor.archive"; contractorId: string; archived: boolean }
  | { type: "invoice.create"; residentId: string; month: string; due: string; lines: { label: string; cents: number }[] }
  | { type: "lease.save"; lease: Omit<Lease, "id" | "homeId"> & { id?: string } }
  | { type: "rent.run"; month: string; leaseIds: string[] }
  | { type: "payments.record"; rows: PaymentRow[] }
  | { type: "payment.remove"; invoiceId: string; paymentId: string }
  | { type: "invoice.remind"; invoiceId: string }
  | { type: "invoice.paid"; invoiceId: string }
  | { type: "invoice.resolve"; invoiceId: string; outcome: "corrected" | "upheld"; answer: string; correctionCents?: number }
  | { type: "bill.decide"; billId: string; approved: boolean }
  | { type: "entry.save"; entry: { id?: string; category: string; question: string; answer: string; keywords: string[] } }
  | { type: "entry.remove"; entryId: string }
  | { type: "request.resolve"; requestId: string; resolved: boolean }
  | { type: "settings.save"; settings: Settings }
  // contractor
  | { type: "slots.save"; slots: string[] }
  | { type: "job.accept"; ticketId: string; slotId: string }
  | { type: "job.decline"; ticketId: string }
  | { type: "job.complete"; ticketId: string; note: string; cents: number; reference: string };
