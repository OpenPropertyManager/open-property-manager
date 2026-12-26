import { STARTERS } from "./agent";
import { draftStatement } from "./owners";
import { nextVisit, slotText } from "./text";
import { dayOf } from "./time";
import type { Attachment, Bill, Contractor, Doc, FileRef, Home, Inspection, Invoice, Lease, Owner, Resident, Room, State, Task, Text, Ticket } from "./types";

/** Everything here is fictional: city, people and companies. */

export const STATE_VERSION = 11;

/** A file of the sample data. Pictures are in public/samples, PDF files are written by src/client/samples.ts. */
const sample = (name: string, mime: "application/pdf" | "image/jpeg" = "application/pdf"): FileRef => ({ id: `sample-${name}`, mime, size: 0 });

/** Every list, empty. Add a new kind of record here, in the types and in src/server/db. */
export const NO_RECORDS = {
  homes: [], residents: [], contractors: [], tickets: [], leases: [], invoices: [], bills: [], entries: [], requests: [], owners: [], statements: [], tasks: [],
  documents: [], templates: [], inspections: [], settlements: [],
} satisfies Omit<State, "version" | "seq" | "settings">;

export const defaultRooms = (): Room[] => [
  { id: "living", name: { k: "room.living" }, x: 2, y: 2, w: 54, h: 36 },
  { id: "kitchen", name: { k: "room.kitchen" }, x: 56, y: 2, w: 42, h: 24 },
  { id: "hallway", name: { k: "room.hallway" }, x: 56, y: 26, w: 16, h: 42 },
  { id: "bathroom", name: { k: "room.bathroom" }, x: 72, y: 26, w: 26, h: 42 },
  { id: "bedroom", name: { k: "room.bedroom" }, x: 2, y: 38, w: 54, h: 30 },
];

/** A simple drawing for a list of rooms: rows of equal blocks. Real drawings can be uploaded. */
export function layoutRooms(rooms: Pick<Room, "id" | "name">[]): Room[] {
  const rows = rooms.length <= 3 ? 1 : rooms.length <= 8 ? 2 : 3;
  const perRow = Math.ceil(rooms.length / rows);
  return rooms.map((r, i) => {
    const row = Math.floor(i / perRow);
    const inRow = Math.min(perRow, rooms.length - row * perRow);
    const w = 96 / inRow;
    return { ...r, x: 2 + (i % perRow) * w, y: 2 + row * (66 / rows), w, h: 66 / rows };
  });
}

const defaultAssets = (): Home["assets"] => [
  { id: "boiler", name: { k: "asset.boiler" }, detail: { k: "asset.boilerDetail" }, roomId: "kitchen" },
  { id: "valve", name: { k: "asset.valve" }, detail: { k: "asset.meterCupboard" }, roomId: "hallway" },
  { id: "fuses", name: { k: "asset.fuses" }, detail: { k: "asset.meterCupboard" }, roomId: "hallway" },
];

const home = (id: string, street: string, number: string, postalCode: string, x: number, y: number): Home => ({
  id, street, number, postalCode, city: "Waterstad", at: { x, y }, rooms: defaultRooms(), assets: defaultAssets(),
});

const contractors: Contractor[] = [
  {
    id: "c1", name: "De Vries Plumbing", trades: ["plumbing"], gasCertified: false, roundTheClock: false, archived: false,
    base: { x: 7.2, y: 0.9 }, hourlyRate: 62, visits: 48, firstTimeFixes: 43, ratingSum: 188, ratingCount: 41,
    planned: [{ day: 1, at: { x: 4.9, y: 2.5 }, label: { k: "visit.tap" } }, { day: 3, at: { x: 7, y: 1.5 }, label: { k: "visit.inspection" } }],
    freeSlots: ["1-pm", "2-am", "4-am"],
  },
  {
    id: "c2", name: "Waterstad Installations", trades: ["plumbing", "heating"], gasCertified: true, roundTheClock: true, archived: false,
    base: { x: 3.1, y: 3.4 }, hourlyRate: 84, visits: 112, firstTimeFixes: 101, ratingSum: 410, ratingCount: 93,
    planned: [{ day: 0, at: { x: 1.2, y: 4.2 }, label: { k: "visit.boiler" } }, { day: 2, at: { x: 5, y: 1.8 }, label: { k: "visit.radiator" } }],
    freeSlots: ["0-pm", "2-pm", "3-am"],
  },
  {
    id: "c3", name: "Yilmaz Electric", trades: ["electrical"], gasCertified: false, roundTheClock: true, archived: false,
    base: { x: 5.6, y: 3.9 }, hourlyRate: 68, visits: 64, firstTimeFixes: 58, ratingSum: 262, ratingCount: 55,
    planned: [{ day: 2, at: { x: 4.2, y: 2.6 }, label: { k: "visit.smoke" } }],
    freeSlots: ["0-am", "2-pm", "3-pm"],
  },
  {
    id: "c4", name: "Klus & Co", trades: ["general", "locks", "plumbing"], gasCertified: false, roundTheClock: false, archived: false,
    base: { x: 2.2, y: 1.2 }, hourlyRate: 48, visits: 3, firstTimeFixes: 3, ratingSum: 15, ratingCount: 3,
    planned: [], freeSlots: ["0-pm", "1-am", "3-am", "4-pm"],
  },
  {
    id: "c5", name: "Slotwacht 24", trades: ["locks"], gasCertified: false, roundTheClock: true, archived: false,
    base: { x: 6.4, y: 2.6 }, hourlyRate: 79, visits: 37, firstTimeFixes: 35, ratingSum: 146, ratingCount: 32,
    planned: [{ day: 3, at: { x: 6, y: 3 }, label: { k: "visit.lock" } }],
    freeSlots: ["0-am", "1-pm", "4-pm"],
  },
  {
    id: "c6", name: "Bakker Climate", trades: ["heating"], gasCertified: true, roundTheClock: false, archived: false,
    base: { x: 5.1, y: 0.8 }, hourlyRate: 71, visits: 29, firstTimeFixes: 23, ratingSum: 99, ratingCount: 26,
    planned: [{ day: 1, at: { x: 4.6, y: 1.7 }, label: { k: "visit.thermostat" } }],
    freeSlots: ["1-pm", "3-pm", "4-am"],
  },
];

const entry = (n: 1 | 2 | 3 | 4 | 5 | 6, category: Text, keywords: string[]) => ({
  id: `k${n}`, category, question: { k: `faq.${n}.q` } as const, answer: { k: `faq.${n}.a` } as const, keywords,
});

export const NOOR = "r1";

export function initialState(now: Date = new Date()): State {
  const at = (days: number, hours = 0) => new Date(now.getTime() + days * 864e5 + hours * 36e5).toISOString();
  const day = (days: number) => dayOf(at(days));
  const [year, monthNow] = day(0).split("-").map(Number);
  const month = (offset: number) => new Date(Date.UTC(year, monthNow - 1 + offset, 1)).toISOString().slice(0, 7);

  const homes = [
    home("h1", "Lindengracht", "42B", "1015 KH", 4.4, 2.2),
    home("h2", "Lindengracht", "44", "1015 KJ", 4.5, 2.3),
    home("h3", "Molenpad", "7", "1016 GL", 3.4, 2.9),
    home("h4", "Havenkade", "18", "1019 AB", 6.3, 1.7),
    home("h5", "Havenkade", "20", "1019 AB", 6.4, 1.8),
    home("h6", "Stationsplein", "3C", "1012 AB", 2.6, 3.8),
    home("h7", "Molenpad", "9", "1016 GL", 3.5, 3),
  ].map((h) => ({ ...h, ownerId: ["h1", "h2", "h4", "h5"].includes(h.id) ? "o1" : h.id === "h3" ? "o2" : undefined, ...(h.id === "h1" && { planImage: "sample:plan.png" }) }));
  const owners: Owner[] = [
    { id: "o1", name: "Van Dijk Family", email: "vandijk@example.com", feeBp: 600, since: `${month(-1)}-01`, archived: false },
    { id: "o2", name: "Harbour Invest", email: "harbour@example.com", feeBp: 550, since: `${month(-1)}-01`, archived: false },
  ];

  const resident = (id: string, name: string, homeId: string, status: Resident["status"], leaseDays: number, lang: Resident["lang"] = "en"): Resident => ({
    id, name, homeId, status, lang, leaseStart: day(leaseDays), contactBy: "email",
    email: `${name.split(" ")[0].toLowerCase()}@example.com`, phone: `06 5555 010${id.slice(1)}`,
  });
  const residents = [
    resident(NOOR, "Noor Jansen", "h1", "active", -640),
    resident("r2", "Daan Visser", "h2", "active", -410, "nl"),
    resident("r3", "Elif Kaya", "h3", "active", -220, "nl"),
    resident("r4", "Marcus Reed", "h4", "active", -95),
    resident("r5", "Sofia Marino", "h5", "invited", -3),
    resident("r6", "Tim Bos", "h6", "imported", 12, "nl"),
    resident("r7", "Lena Reed", "h4", "active", -95),
  ];

  const ticket = (t: Pick<Ticket, "id" | "residentId" | "homeId" | "title" | "description" | "status"> & Partial<Ticket>, days: number): Ticket => ({
    urgency: "routine", needsGasCertificate: false, acknowledged: true, human: false, declinedBy: [], reopened: 0, quickReplies: [], draft: null,
    createdAt: at(days), updatedAt: at(days),
    messages: [
      { id: 1, at: at(days), from: "tenant", text: t.description },
      { id: 2, at: at(days, 0.05), from: "agent", tone: "update", text: { k: "agent.sent", p: { id: t.id } } },
    ],
    events: [{ at: at(days), by: "tenant", text: { k: "event.sent" } }],
    ...t,
  });

  /** What happened to a repair before today, so its page and the figures tell the same story. The visit is on the first weekday from then on. */
  const past = (reported: number, contractorId: string, offered: number, visit: { slotId: string; on: string } | number, note?: Text): Pick<Ticket, "events" | "updatedAt"> => {
    let days = typeof visit === "number" ? visit : 0;
    while (typeof visit === "number" && (new Date(day(days)).getUTCDay() + 6) % 7 > 4) days++;
    const { slotId, on } = typeof visit === "number" ? { slotId: `${(new Date(day(days)).getUTCDay() + 6) % 7}-am`, on: day(days) } : visit;
    const line = (when: number, hours: number, by: Ticket["events"][number]["by"], text: Text) => ({ at: at(when, hours), by, text });
    const events = [
      line(reported, 0, "tenant", { k: "event.sent" }),
      line(reported, offered, "manager", { k: "event.offered", p: { name: contractors.find((c) => c.id === contractorId)!.name } }),
      line(reported, offered + 2, "contractor", { k: "event.accepted", p: { when: slotText(slotId, on) } }),
      ...(note ? [line(days, 0, "contractor", { k: "event.completed", p: { note } }), line(days, 20, "tenant", { k: "event.solved" })] : []),
    ];
    return { events, updatedAt: events.at(-1)!.at };
  };
  /** What was said after the report, with the photo the renter sent along. */
  const talk = (id: string, days: number, report: Text, photo: string, more: Ticket["messages"][number]["text"], rest: Pick<Ticket["messages"][number], "from" | "text">[] = []): Pick<Ticket, "messages"> => ({
    messages: ([
      { from: "tenant", text: report }, { from: "tenant", text: more, photo: `sample:${photo}.jpg` }, ...rest,
      { from: "agent", tone: "update", text: { k: "agent.sent", p: { id } } },
    ] as Omit<Ticket["messages"][number], "id" | "at">[]).map((m, i) => ({ id: i + 1, at: at(days, i * 0.02), ...m })),
  });
  const attach = (id: string, name: Text, file: FileRef, days: number, from: Attachment["from"], seenBy: Attachment["seenBy"] = []): Attachment => ({ id, name, file, at: at(days), from, seenBy });
  const office: Attachment["from"] = { role: "manager", id: "m1" };
  const booked = { slotId: "3-am", on: nextVisit("3-am", at(-1)) };

  const tickets: Ticket[] = [
    ticket({ id: "T-104", residentId: "r3", homeId: "h3", title: { k: "topic.lock" }, description: { k: "seed.lock" }, roomId: "hallway", trade: "locks", urgency: "urgent", why: { k: "seed.lockWhy" }, estimate: [75, 170], status: "awaiting_approval", ...talk("T-104", -0.15, { k: "seed.lock" }, "door", { k: "seed.lockMore" }) }, -0.15),
    ticket({ id: "T-103", residentId: "r4", homeId: "h4", title: { k: "topic.power" }, description: { k: "seed.power" }, roomId: "living", trade: "electrical", why: { k: "seed.powerWhy" }, estimate: [85, 190], status: "accepted", contractorId: "c3", slotId: booked.slotId, visitOn: booked.on, ...past(-2, "c3", 22, booked), ...talk("T-103", -2, { k: "seed.power" }, "fuses", { k: "seed.powerMore" }),
      files: [attach("a1", { k: "smp.fuses" }, sample("fuse-box"), -1.2, office, ["contractor"])] }, -2),
    ticket({ id: "T-102", residentId: "r2", homeId: "h2", title: { k: "topic.heating" }, description: { k: "seed.heating" }, roomId: "living", trade: "heating", needsGasCertificate: true, urgency: "urgent", estimate: [95, 220], status: "closed", contractorId: "c6", completionNote: { k: "seed.heatingDone" }, rating: 4, ...past(-19, "c6", 1, -18, { k: "seed.heatingDone" }), ...talk("T-102", -19, { k: "seed.heating" }, "boiler", { k: "seed.heatingMore" }),
      files: [attach("a2", { k: "smp.report" }, sample("report-boiler"), -17, { role: "contractor", id: "c6" }, ["tenant"])] }, -19),
    ticket({ id: "T-101", residentId: NOOR, homeId: "h1", title: { k: "topic.leak" }, description: { k: "seed.leak" }, roomId: "bathroom", trade: "plumbing", estimate: [90, 180], status: "closed", contractorId: "c1", completionNote: { k: "seed.leakDone" }, rating: 5, ...past(-47, "c1", 5, -45, { k: "seed.leakDone" }), ...talk("T-101", -47, { k: "seed.leak" }, "tap", { k: "seed.leakMore" }) }, -47),
    ticket({ id: "T-100", residentId: "r2", homeId: "h2", title: { k: "seed.ceilingTitle" }, description: { k: "seed.ceiling" }, roomId: "bathroom", trade: "plumbing", urgency: "urgent", estimate: [550, 700], status: "closed", contractorId: "c2", completionNote: { k: "seed.ceilingDone" }, rating: 5, ...past(-84, "c2", 6, -72, { k: "seed.ceilingDone" }),
      messages: [...talk("T-100", -84, { k: "seed.ceiling" }, "ceiling", { k: "seed.ceilingSay" }).messages.toSpliced(1, 0, { id: 9, at: at(-84, 0.01), from: "agent", text: { k: "seed.ceilingAsk" } }), { id: 10, at: at(-80), from: "manager", text: { k: "seed.ceilingOffice" } }],
      files: [attach("a3", { k: "smp.quote" }, sample("quote-ceiling"), -81, { role: "contractor", id: "c2" }), attach("a4", { k: "smp.after" }, sample("ceiling-done", "image/jpeg"), -72, { role: "contractor", id: "c2" }, ["tenant"])] }, -84),
    ticket({ id: "T-99", residentId: "r3", homeId: "h3", title: { k: "seed.fanTitle" }, description: { k: "seed.fan" }, roomId: "bathroom", trade: "general", estimate: [60, 150], status: "closed", contractorId: "c4", completionNote: { k: "seed.fanDone" }, rating: 5, ...past(-118, "c4", 20, -114, { k: "seed.fanDone" }) }, -118),
  ];

  const rent = (id: string, residentId: string, offset: number, due: number, service: number, status: Invoice["status"], extra: Partial<Invoice> = {}): Invoice => ({
    id, residentId, leaseId: `L-${residentId.slice(1)}`, month: month(offset), due: day(due), status, remindedAt: [],
    lines: [
      { label: { k: "line.rent" }, cents: 98500 },
      { label: { k: "line.service" }, cents: service, service: true },
      { label: { k: "line.heating" }, cents: 7200 },
    ],
    ...(status === "paid" && { payments: [{ id: `p-${id}`, cents: 98500 + service + 7200, on: day(Math.min(due, 0) - 1), reference: id }] }),
    ...extra,
  });
  const lease = (residentId: string, homeId: string, startDays: number, serviceCents: number, endDays?: number): Lease => ({
    id: `L-${residentId.slice(1)}`, residentId, homeId, start: day(startDays), end: endDays ? day(endDays) : "", rentCents: 98500, serviceCents, depositCents: 197000, dueDay: 1,
  });
  // One renter still needs a lease and one contract ends soon, so there is something to do.
  const leases = [lease(NOOR, "h1", -640, 15850), lease("r2", "h2", -410, 13600), lease("r3", "h3", -220, 13600), lease("r4", "h4", -95, 15850, 52), lease("r5", "h5", -3, 13600)];
  leases[0].increases = [{ from: `${month(2)}-01`, bp: 310, rentCents: 101554, at: at(-6) }];
  leases[3].coIds = ["r7"];
  const invoices = [
    rent("F-2001", NOOR, 0, 9, 8650, "open"),
    rent("F-1901", NOOR, -1, -21, 6400, "paid", { payments: [{ id: "p-F-1901", cents: 112100, on: `${month(-1)}-02`, reference: "F-1901" }] }),
    rent("F-2002", "r2", 0, 9, 6400, "paid"),
    rent("F-2003", "r3", 0, -4, 6400, "open", { payments: [{ id: "p-F-2003", cents: 50000, on: day(-5), reference: "Elif Kaya" }] }),
    rent("F-2004", "r4", 0, 9, 8650, "disputed", { dispute: { reason: { k: "seed.dispute" }, at: at(-1) } }),
  ];

  // Earlier months, all paid on time, so the overview shows how the rent came in.
  for (const [r, residentId] of [NOOR, "r2", "r3", "r4"].entries())
    for (let back = 1; back <= (residentId === "r4" ? 2 : 5); back++) {
      const id = `F-${20 - back}0${r + 1}`;
      if (invoices.some((i) => i.id === id)) continue;
      invoices.push(rent(id, residentId, -back, 0, 6400, "paid", { due: `${month(-back)}-05`, payments: [{ id: `p-${id}`, cents: 112100, on: `${month(-back)}-0${r + 1}`, reference: id }] }));
    }

  const bills: Bill[] = [
    { id: "b1", contractorId: "c1", ticketId: "T-101", reference: "DV-2201", cents: 14850, status: "approved", at: at(-42), file: sample("bill-b1") },
    { id: "b2", contractorId: "c6", ticketId: "T-102", reference: "BC-0418", cents: 26900, status: "review", at: at(-15), file: sample("bill-b2") },
    { id: "b3", contractorId: "c2", ticketId: "T-100", reference: "WI-26441", cents: 64000, status: "paid", at: at(-67), file: sample("bill-b3") },
    { id: "b4", contractorId: "c4", ticketId: "T-99", reference: "KC-0093", cents: 8650, status: "paid", at: at(-109), file: sample("bill-b4") },
  ];

  const tasks: Task[] = [
    { id: "t1", title: { k: "seed.task1" }, due: day(-1), homeId: "h3", repeat: "year", done: false },
    { id: "t2", title: { k: "seed.task2" }, due: day(5), homeId: "h7", repeat: "none", done: false },
    { id: "t3", title: { k: "seed.task3" }, due: day(41), repeat: "year", done: false },
  ];

  const documents: Doc[] = [
    { id: "D-3", name: { k: "seed.addendum" }, kind: "lease", homeId: "h1", residentId: NOOR, at: at(-2), shared: true, body: { k: "tpl.addendum.body" }, signers: [NOOR], signatures: [] },
    { id: "D-2", name: { k: "seed.certificate" }, kind: "certificate", homeId: "h3", at: at(-345), expires: day(20), shared: true, file: sample("gas-check") },
    { id: "D-8", name: { k: "smp.service" }, kind: "letter", homeId: "h4", residentId: "r4", at: `${month(-1)}-20T09:00:00.000Z`, shared: true, file: sample("service-letter") },
    { id: "D-6", name: { k: "smp.policy" }, kind: "other", at: at(-290), expires: day(75), shared: false, file: sample("insurance") },
    { id: "D-4", name: { k: "smp.energy" }, kind: "certificate", homeId: "h1", at: at(-900), expires: day(2752), shared: true, file: sample("energy-label") },
    { id: "D-5", name: { k: "smp.rules" }, kind: "other", homeId: "h1", at: at(-640), shared: true, file: sample("house-rules") },
    { id: "D-7", name: { k: "smp.boiler" }, kind: "other", homeId: "h1", at: at(-640), shared: true, file: sample("boiler-guide") },
    { id: "D-1", name: { k: "tpl.lease" }, kind: "lease", homeId: "h1", residentId: NOOR, at: at(-645), shared: true, body: { k: "tpl.lease.body" }, signers: [NOOR], signatures: [{ residentId: NOOR, name: "Noor Jansen", at: at(-643) }] },
  ];
  /** The move-in inspection: everything fine, except the rooms that are named. */
  const moveIn = (id: string, homeId: string, renterIds: string[], days: number, fair: Record<string, Text>): Inspection => ({
    id, homeId, renterIds, kind: "in", on: day(days), keys: "3", note: "", doneAt: at(days, 1), meters: { electricity: "18402", gas: "7731", water: "409" },
    items: [...defaultRooms().map((r) => ({ id: r.id, name: r.name })), { id: "general", name: { k: "insp.general" } as Text }].map((r) => ({ ...r, condition: fair[r.id] ? ("fair" as const) : ("good" as const), note: fair[r.id] ?? "", photos: fair[r.id] ? [sample(r.id === "living" ? "floor" : "tile", "image/jpeg")] : [] })),
    signatures: renterIds.slice(0, 1).map((r) => ({ residentId: r, name: residents.find((x) => x.id === r)!.name, at: at(days, 2) })),
  });
  const inspections = [moveIn("V-2", "h4", ["r4", "r7"], -95, { living: { k: "seed.floor" } }), moveIn("V-1", "h1", [NOOR], -640, { bathroom: { k: "seed.tile" } })];

  const state: State = structuredClone({
    version: STATE_VERSION,
    seq: 100,
    settings: { orgName: "Waterstad Homes", email: "office@example.com", phone: "020 555 0100", emergencyPhone: "020 555 0199", address: "Stationsplein 1, Waterstad", iban: "NL91ABNA0417164300", lateFeeCents: 4000, lateFeeDays: 14 },
    homes, residents, contractors, tickets, leases, invoices, bills, owners, statements: [], tasks, documents, inspections, templates: [], settlements: [],
    entries: [
      entry(1, { k: "category.power" }, ["tripped fuse", "reset a fuse", "breaker", "zekering", "stop omgeslagen"]),
      entry(2, { k: "category.heating" }, ["bleed", "ontlucht"]),
      entry(3, { k: "category.water" }, ["shut-off", "shut off", "main valve", "turn off the water", "hoofdkraan", "water afsluiten"]),
      entry(4, { k: "category.home" }, ["light bulb", "lamp vervangen"]),
      entry(5, { k: "category.home" }, ["mould", "mold", "ventilat", "schimmel", "kuf"]),
      entry(6, { k: "category.moving" }, ["move out", "end my lease", "cancel my lease", "huur opzeggen", "verhuiz", "tasin", "kira sozlesme"]),
    ],
    requests: [{ id: "q1", residentId: "r4", message: { k: "seed.request" }, at: at(-1, 3), resolved: false }],
  });
  // Last month is settled for one owner, so there is a statement to look at and one to make.
  state.statements = [{ id: "S-90", ownerId: "o1", month: month(-1), at: `${month(0)}-01T09:00:00.000Z`, lines: draftStatement(state, "o1", month(-1)) }];
  return state;
}

export { STARTERS };
