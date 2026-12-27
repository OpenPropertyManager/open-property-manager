import type { Key } from "@/i18n/catalog";

/**
 * Domain types. Nothing in src/core knows about React, a database, a cloud
 * provider or a language model.
 */

export type Lang = "en" | "nl";

/** A translatable message: a catalog key plus values. Rendered in the reader's language. */
export type Msg = { k: Key; p?: Record<string, Text | number> };
/** Free text typed by a person (or a model), or a translatable message. */
export type Text = string | Msg;

export type Role = "tenant" | "manager" | "contractor" | "owner";
export type Actor = { role: Role; id: string };

export type Trade = "plumbing" | "heating" | "electrical" | "locks" | "general";
export type Urgency = "emergency" | "urgent" | "routine";
export type Point = { x: number; y: number }; // kilometres on the city map

export type Settings = { orgName: string; email: string; phone: string; address: string; /** Where renters pay to. */ iban?: string;
  /** Decides when a day starts, for example Europe/Amsterdam. */
  timeZone?: string;
  /** A fee for paying late. Zero or empty: none. Only after a reminder and this many days. */
  lateFeeCents?: number; lateFeeDays?: number;
  /** Someone answers it day and night. Renters see it with the safety steps. */
  emergencyPhone?: string;
  /** Also hears about an emergency that nobody takes over. Only managers see it. */
  backupEmail?: string };

/** A file that is stored outside the records, so lists stay small. */
export type FileRef = { id: string; mime: string; size: number };

/** A file on a repair: a quote, a report, a photo of the result. */
export type Attachment = { id: string; name: Text; file: FileRef; at: string; from: Actor;
  /** Who can open it besides the office and whoever added it. */
  seenBy: ("tenant" | "contractor")[] };

export type DocKind = "lease" | "letter" | "certificate" | "report" | "other";
export type Signature = { residentId: string; name: string; at: string; /** Fingerprint of the text or file that was agreed to. */ of?: string };
/** An uploaded file, or a text made from a template. */
export type Doc = {
  id: string;
  name: Text;
  kind: DocKind;
  homeId?: string;
  residentId?: string;
  at: string;
  /** The last day it is valid, for certificates and insurance. */
  expires?: string;
  /** The renter can see it. */
  shared: boolean;
  file?: FileRef;
  body?: Text;
  /** Renters who are asked to agree, and who did. A signed text never changes. */
  signers?: string[];
  signatures?: Signature[];
};
/** Text with {{fields}} that are filled in from a renter, a home and a lease. */
export type Template = { id: string; name: Text; kind: DocKind; body: Text; sign: boolean };

export type Condition = "good" | "fair" | "bad";
export type InspectionItem = { id: string; name: Text; condition?: Condition; note: Text; photos: FileRef[] };
export type Meter = "electricity" | "gas" | "water";
export type Inspection = {
  id: string;
  homeId: string;
  /** Everyone on the lease at that moment. */
  renterIds: string[];
  kind: "in" | "out" | "check";
  on: string;
  items: InspectionItem[];
  meters: Partial<Record<Meter, string>>;
  keys: string;
  note: string;
  /** Finished: the renter sees it and it no longer changes. */
  doneAt?: string;
  signatures: (Signature & { remark?: string })[];
};

/** What one renter used of the service costs in a year, against what they paid in advance. */
export type ServiceCost = { label: string; cents: number; homeIds: string[] };
export type Settlement = {
  id: string;
  leaseId: string;
  homeId: string;
  year: number;
  at: string;
  days: number;
  of: number;
  lines: { label: string; total: number; homes: number; cents: number }[];
  advanceCents: number;
  /** The renter pays the difference on this invoice... */
  invoiceId?: string;
  /** ...or gets money back, and this is when. */
  refundedOn?: string;
};

/** Floor plan units: a plan is 100 wide and 70 high. */
export type Room = { id: string; name: Text; x: number; y: number; w: number; h: number };
export type Asset = { id: string; name: Text; detail: Text; roomId: string };
export type Home = {
  id: string;
  street: string;
  number: string;
  postalCode: string;
  city: string;
  /** Where it is on the map. Unknown for homes that were imported or typed in. */
  at?: Point;
  rooms: Room[];
  assets: Asset[];
  /** Uploaded floor plan: a small JPEG, PNG or WebP data URL, or the address of a stored file. */
  planImage?: string;
  /** Whose home it is. Empty when the organisation owns it. */
  ownerId?: string;
};

/** Someone whose homes are managed by this organisation. */
export type Owner = {
  id: string;
  name: string;
  email: string;
  /** Management fee over the money received, in hundredths of a percent: 600 is 6%. */
  feeBp: number;
  /** Money that came in or went out before this day was settled elsewhere. */
  since: string;
  archived: boolean;
};

export type StatementLine = { kind: "rent" | "cost" | "correction" | "fee"; ref: string; homeId?: string; label: Text; on?: string; cents: number };
/** What an owner receives over one month. Frozen when published; later changes go on the next one. */
export type Statement = { id: string; ownerId: string; month: string; at: string; lines: StatementLine[] };

export type Repeat = "none" | "month" | "quarter" | "year";
export type Task = { id: string; title: Text; due: string; homeId?: string; repeat: Repeat; done: boolean; lastDone?: string;
  /** The day of the month it belongs to, so the 31st comes back after a short month. */ day?: number };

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
  /** Moves out on this day. With others on the lease, it ends when everyone leaves. */
  leavingOn?: string;
};

export type Slot = { id: string; day: number; part: "am" | "pm" | "now" };
export type PlannedVisit = { day: number; at: Point; label: Text };

export type Contractor = {
  id: string;
  name: string;
  trades: Trade[];
  gasCertified: boolean;
  /** The last day the gas certificate is valid, when known. */
  gasUntil?: string;
  roundTheClock: boolean;
  /** Unknown until a location is known; then distance does not count. */
  base?: Point;
  email?: string;
  phone?: string;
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
  /** Only when an AI model is switched on: who wrote this answer. */
  by?: AnsweredBy;
};
/** `failed` and `limit` mean that the scripted agent stood in for the model, and why. */
export type AnsweredBy = "model" | "failed" | "limit";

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
  /** Not in one of the rooms: the stairs, a balcony, the whole home. */
  elsewhere?: boolean;
  severityAsked?: boolean;
  ready: boolean;
};
export type DisputeDraft = { kind: "dispute"; invoiceId: string; reason: string; ready: boolean };
export type Draft = RepairDraft | DisputeDraft;

export type Ticket = {
  id: string;
  /** Empty when nobody lives there and a manager logged it. */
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
  files?: Attachment[];
  createdAt: string;
  updatedAt: string;
};

export type Lease = {
  id: string;
  residentId: string;
  /** Others on the same lease. They see the same invoices and share the rent. */
  coIds?: string[];
  homeId: string;
  start: string;
  /** The last day. Empty while the lease has no end date. */
  end: string;
  rentCents: number;
  serviceCents: number;
  depositCents: number;
  /** Rent is due on this day of the month, 1 to 28. */
  dueDay: number;
  /** Announced rent changes, oldest first. `rentCents` is the rent before the first one. */
  increases?: RentIncrease[];
};
/** `from` is the first day of a month; `bp` is the raise in hundredths of a percent. */
export type RentIncrease = { from: string; bp: number; rentCents: number; at: string };

/** Money that arrived. `bankId` marks a line of a bank statement, so importing it again changes nothing. */
export type Payment = { id: string; cents: number; on: string; reference: string; bankId?: string; /** The account it came from, to recognise the next one. */ iban?: string;
  /** Moved from or to another invoice. Both halves have the same id. */ moved?: string };
export type PaymentRow = Omit<Payment, "id" | "moved"> & { invoiceId: string };

export type InvoiceLine = { label: Text; cents: number; /** An advance on the service costs, settled once a year. */ service?: boolean };
export type Invoice = {
  id: string;
  residentId: string;
  month: string; // YYYY-MM
  due: string;
  lines: InvoiceLine[];
  status: "open" | "paid" | "disputed" | "cancelled";
  cancelled?: { reason: Text; at: string };
  /** The rent for that month, so the monthly run leaves it out. */
  rent?: boolean;
  /** Not the rent of a month: the yearly settlement of service costs. */
  kind?: "service";
  dispute?: { reason: Text; at: string; answer?: string; outcome?: "corrected" | "upheld" };
  remindedAt: string[];
  /** Set when it came from the monthly rent run. */
  leaseId?: string;
  payments?: Payment[];
  /** Online payments a manager took off again: the provider may still report them. */
  undone?: string[];
};

export type Bill = {
  id: string;
  contractorId: string;
  ticketId: string;
  reference: string;
  cents: number;
  status: "review" | "approved" | "rejected" | "paid";
  at: string;
  /** Why it was rejected. */
  reason?: string;
  /** The invoice itself, as the contractor sent it. */
  file?: FileRef;
};

export type Entry = { id: string; category: Text; question: Text; answer: Text; keywords: string[] };
export type ContactRequest = { id: string; residentId: string; message: Text; at: string; resolved: boolean; answer?: string };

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
  owners: Owner[];
  statements: Statement[];
  tasks: Task[];
  documents: Doc[];
  templates: Template[];
  inspections: Inspection[];
  settlements: Settlement[];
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
  lang?: Lang;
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
  | { type: "document.sign"; documentId: string; name: string; /** What was on screen, see fingerprint(). */ of: string }
  | { type: "inspection.sign"; inspectionId: string; name: string; remark: string }
  // anyone who works on a repair
  | { type: "ticket.attach"; ticketId: string; name: string; file: FileRef; /** Only the office chooses this. */ seenBy?: Attachment["seenBy"] }
  | { type: "ticket.detach"; ticketId: string; attachmentId: string }
  // manager
  | { type: "document.save"; document: { id?: string; name: string; kind: DocKind; homeId?: string; residentId?: string; expires?: string; shared: boolean; file?: FileRef; body?: string; sign: boolean } }
  | { type: "document.remove"; documentId: string }
  | { type: "template.save"; template: { id?: string; name: string; kind: DocKind; body: string; sign: boolean } }
  | { type: "template.remove"; templateId: string }
  | { type: "inspection.start"; homeId: string; kind: Inspection["kind"]; on: string }
  | { type: "inspection.item"; inspectionId: string; itemId: string; condition?: Condition; note: string; photos: FileRef[] }
  | { type: "inspection.save"; inspectionId: string; on: string; meters: Partial<Record<Meter, string>>; keys: string; note: string }
  | { type: "inspection.finish"; inspectionId: string }
  | { type: "inspection.reopen"; inspectionId: string }
  | { type: "inspection.remove"; inspectionId: string }
  | { type: "service.settle"; year: number; costs: ServiceCost[]; advances: { leaseId: string; cents: number }[] }
  | { type: "service.cancel"; settlementId: string }
  | { type: "service.refunded"; settlementId: string; undo?: boolean }
  | { type: "invoice.fee"; invoiceId: string }
  | { type: "ticket.acknowledge"; ticketId: string }
  | { type: "ticket.offer"; ticketId: string; contractorId: string }
  | { type: "ticket.withdraw"; ticketId: string }
  | { type: "ticket.urgency"; ticketId: string; urgency: Urgency }
  | { type: "ticket.reply"; ticketId: string; text: string }
  | { type: "ticket.handback"; ticketId: string }
  | { type: "ticket.close"; ticketId: string; reason: string }
  | { type: "ticket.log"; homeId: string; description: string; trade: Trade; urgency: Urgency; roomId: string }
  | { type: "ticket.confirm"; ticketId: string; solved: boolean }
  | { type: "ticket.classify"; ticketId: string; trade: Trade; roomId: string }
  | { type: "ticket.reopen"; ticketId: string }
  | { type: "residents.import"; rows: ImportRow[] }
  | { type: "resident.invite"; residentId: string }
  | { type: "resident.save"; resident: Pick<Resident, "name" | "email" | "phone" | "homeId" | "leaseStart" | "lang"> & { id?: string } }
  | { type: "resident.remove"; residentId: string }
  | { type: "resident.moveOut"; residentId: string; on?: string }
  | { type: "resident.restore"; residentId: string }
  | { type: "home.save"; home: Pick<Home, "street" | "number" | "postalCode" | "city"> & { id?: string } }
  | { type: "home.remove"; homeId: string }
  | { type: "home.rooms"; homeId: string; rooms: { id?: string; name: string }[] }
  | { type: "home.plan"; homeId: string; image: string | null }
  | { type: "asset.save"; homeId: string; asset: { id?: string; name: string; detail: string; roomId: string } }
  | { type: "asset.remove"; homeId: string; assetId: string }
  | { type: "contractor.save"; contractor: Pick<Contractor, "name" | "trades" | "gasCertified" | "gasUntil" | "roundTheClock" | "hourlyRate" | "email" | "phone"> & { id?: string } }
  | { type: "contractor.archive"; contractorId: string; archived: boolean }
  | { type: "invoice.create"; residentId: string; rent?: boolean; month: string; due: string; lines: { label: string; cents: number; service?: boolean }[] }
  | { type: "lease.save"; lease: Omit<Lease, "id" | "homeId" | "increases"> & { id?: string } }
  | { type: "lease.remove"; leaseId: string }
  | { type: "rent.run"; month: string; leaseIds: string[] }
  | { type: "payments.record"; rows: PaymentRow[] }
  /** What the payment provider says about one payment now: `backCents` was refunded or charged back. */
  | { type: "payment.online"; invoiceId: string; ref: string; cents: number; backCents: number; on: string; reference: string }
  | { type: "payment.remove"; invoiceId: string; paymentId: string }
  | { type: "rent.increase"; from: string; bp: number; leaseIds: string[] }
  | { type: "rent.increase.cancel"; leaseId: string; from: string }
  | { type: "invoice.remind"; invoiceId: string }
  | { type: "invoices.remind"; invoiceIds: string[] }
  | { type: "owner.save"; owner: Pick<Owner, "name" | "email" | "feeBp" | "since"> & { id?: string }; homeIds: string[] }
  | { type: "owner.archive"; ownerId: string; archived: boolean }
  | { type: "statement.publish"; ownerId: string; month: string; totalCents: number }
  | { type: "task.save"; task: Pick<Task, "due" | "repeat" | "homeId"> & { id?: string; title: string } }
  | { type: "task.done"; taskId: string }
  | { type: "task.remove"; taskId: string }
  | { type: "invoice.paid"; invoiceId: string }
  | { type: "invoice.resolve"; invoiceId: string; outcome: "corrected" | "upheld"; answer: string; correctionCents?: number }
  | { type: "invoice.cancel"; invoiceId: string; reason: string }
  | { type: "invoice.lower"; invoiceId: string; cents: number; reason: string }
  | { type: "bill.decide"; billId: string; approved: boolean; reason?: string }
  | { type: "bill.paid"; billId: string }
  | { type: "bill.reopen"; billId: string }
  /** Money a renter paid too much: used for another invoice, or paid back when there is none. */
  | { type: "credit.use"; invoiceId: string; to?: string }
  | { type: "entry.save"; entry: { id?: string; category: string; question: string; answer: string; keywords: string[] } }
  | { type: "entry.remove"; entryId: string }
  | { type: "request.answer"; requestId: string; answer: string }
  | { type: "request.resolve"; requestId: string; resolved: boolean }
  | { type: "settings.save"; settings: Settings }
  // contractor, or a manager for them
  | { type: "slots.save"; slots: string[] }
  | { type: "job.accept"; ticketId: string; slotId: string }
  | { type: "job.decline"; ticketId: string }
  | { type: "job.reschedule"; ticketId: string; slotId: string; /** For example: nobody was home, or a part has to be ordered. */ reason?: string }
  | { type: "job.cancel"; ticketId: string; reason: string }
  | { type: "bill.correct"; billId: string; cents: number; reference: string; file?: FileRef }
  | { type: "job.complete"; ticketId: string; note: string; cents: number; reference: string; file?: FileRef };
