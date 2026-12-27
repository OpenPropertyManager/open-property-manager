import { describe, expect, it } from "vitest";
import { say as render } from "@/i18n/catalog";
import { core } from "@/i18n/core";
import { office } from "@/i18n/office";
import { papers } from "@/i18n/papers";
import { ui } from "@/i18n/ui";
import { mayRun, viewFor } from "./access";
import { STARTERS } from "./agent";
import { previewImport, SAMPLE_CSV } from "./csv";
import { fixRate, quality, rankContractors, smoothRating } from "./dispatch";
import { detectHazard } from "./safety";
import { initialState } from "./seed";
import { invoiceTotal } from "./text";
import type { Actor, Command, Lang, State, Text } from "./types";
import { billChecks } from "./bills";
import { WorkflowError } from "./kit";
import { apply } from "./workflow";

const NOW = "2027-01-13T10:00:00.000Z";
const noor: Actor = { role: "tenant", id: "r1" };
const daan: Actor = { role: "tenant", id: "r2" };
const manager: Actor = { role: "manager", id: "m1" };
const vries: Actor = { role: "contractor", id: "c1" };
const start = () => initialState(new Date(NOW));
type Step = [Actor, Command];
const run = (steps: Step[], from: State = start(), now = NOW) => steps.reduce((s, [actor, c]) => apply(s, c, { actor, now }), from);
const ID = "T-105"; // first new ticket after the demo data
const say = (text: string, choice?: string): Step => [noor, { type: "ticket.say", ticketId: ID, text, choice }];
const open = (text: string, choice?: string): Step => [noor, { type: "ticket.start", text, choice }];
const ticket = (s: State, id = ID) => s.tickets.find((t) => t.id === id)!;
const last = (s: State, id = ID) => ticket(s, id).messages.at(-1)!;
const en = (t: Text) => render(t, "en");

const LEAK = "Water is dripping under my kitchen sink";
const reported = () => run([open(LEAK), say("About the same", "topic.leak.fine"), [noor, { type: "ticket.submit", ticketId: ID }]]);
const offered = () => run([[manager, { type: "ticket.offer", ticketId: ID, contractorId: "c1" }]], reported());
const accepted = () => run([[vries, { type: "job.accept", ticketId: ID, slotId: "1-pm" }]], offered());
const done = () => run([[vries, { type: "job.complete", ticketId: ID, note: "New seal", cents: 12000, reference: "DV-1" }]], accepted());

describe("safety", () => {
  it.each([
    ["I smell gas in the hallway", "gas"], ["Ik ruik gas", "gas"], ["there is a gas leak", "gas"], ["Koridorda gaz kokusu var", "gas"], ["Gaz kaçağı var", "gas"], ["het ruikt hier naar gas", "gas"],
    ["The CO alarm is beeping", "carbon_monoxide"], ["De CO-melder gaat af", "carbon_monoxide"], ["Karbonmonoksit alarmı çalıyor", "carbon_monoxide"],
    ["there is smoke coming from the socket", "fire"], ["Er is brand in de keuken", "fire"], ["YANGIN VAR", "fire"], ["Mutfakta duman var", "fire"],
    ["water is dripping onto the socket", "electric"], ["Er lekt water in de meterkast", "electric"], ["Prizin yanına su damlıyor", "electric"], ["I got a shock from the oven", "electric"], ["Er komen vonken uit", "electric"],
    ["Fire!", "fire"], ["Brandlucht in de keuken", "fire"], ["I see fire", "fire"], ["my oven caught fire", "fire"], ["het brandalarm gaat af", "fire"], ["ik ruik een schroeilucht", "fire"], ["Mutfak yanıyor", "fire"],
    ["De CV-ketel lekt gas", "gas"], ["alles staat onder water", "flood"], ["su borusu patladı", "flood"], ["Er stroomt water door het plafond", "flood"], ["Tavandan su akıyor", "flood"],
    ["a pipe burst", "flood"], ["De waterleiding is gesprongen", "flood"], ["Boru patladı", "flood"], ["Evi su bastı", "flood"],
    ["Koolstofmonoxide alarm gaat af", "carbon_monoxide"], ["It smells like rotten eggs in the kitchen", "gas"], ["Mutfakta çürük yumurta kokusu var", "gas"],
    ["Het ruikt aangebrand bij de meterkast", "fire"], ["Het stinkt naar verbrand plastic", "fire"], ["De lamp staat in brand", "fire"], ["Een uur geleden begon het, het brandt nog", "fire"], ["Bisiklet yanıyor", "fire"],
    ["Mijn stopcontact smelt", "electric"], ["The socket is melting", "electric"], ["Ik kreeg een schok van de kraan", "electric"], ["The tap gives me a shock", "electric"], ["Priz eriyor", "electric"],
    ["Het water komt door het plafond", "flood"], ["Er komt water uit het plafond", "flood"], ["Er spuit water uit de leiding", "flood"], ["De waterleiding is gebarsten", "flood"], ["Water is spraying from the pipe", "flood"],
    ["Borudan su fışkırıyor", "flood"], ["Su her yere akıyor", "flood"], ["The ceiling is falling down", "flood"], ["Tavan çöktü", "flood"],
  ])("%s", (text, id) => expect(detectHazard(text)?.id).toBe(id));

  it.each([
    "I burst out laughing", "De branddeur klemt", "Is mijn brandverzekering geregeld?", "Can I put a fireplace in?", "De stroom is uitgevallen", "The fire extinguisher is missing",
    "My radiators are cold", LEAK, "The smoke detector needs a battery", "My gas bill is too high", "My brand new oven is broken", "De rookmelder piept",
    "Sizi rahatsız ettiğim için özür dilerim, musluk bozuk", "Kalorifer peteklerim soğuk", "Duman dedektörünün pili bitti",
    "De elektrische deurbel doet het niet", "Ik heb een vraag over mijn elektriciteitsrekening", "Elektrik faturası çok yüksek", "Het stopcontact werkt niet lekker", "Het rode lampje van de ketel brandt",
    "Het storingslicht van de cv brandt steeds", "Kombinin kırmızı ışığı yanıyor", "De ruit in de slaapkamer is gesprongen", "Er is een tegel gesprongen in de badkamer", "The light in the hall is broken", "Er komt geen warm water uit de kraan",
  ])("no alarm: %s", (text) => expect(detectHazard(text)).toBeNull());

  it("turns the conversation into an emergency with fixed instructions", () => {
    const s = run([open("I smell gas in the hallway")]);
    expect(ticket(s)).toMatchObject({ status: "awaiting_approval", urgency: "emergency", acknowledged: false, trade: "heating" });
    expect(last(s)).toMatchObject({ tone: "danger" });
    expect(last(s).steps).toHaveLength(3);
  });

  it("opens one separate emergency when a repair is already running, and shows the steps in the chat", () => {
    const s = run([say("I smell gas"), say("I still smell gas")], reported());
    expect(s.tickets).toHaveLength(8);
    expect(last(s).tone).toBe("danger");
    expect(en(last(s).text)).toContain("T-106");
    expect(ticket(s, "T-106")).toMatchObject({ urgency: "emergency", residentId: "r1" });
  });

  it("still works when a person has taken over the chat", () => {
    const s = run([[manager, { type: "ticket.reply", ticketId: ID, text: "I'll look at this" }], say("There is a fire in the kitchen")], reported());
    expect(last(s).tone).toBe("danger");
  });
});

describe("agent", () => {
  it("asks for the room and the severity, and sends nothing by itself", () => {
    let s = run([open("My radiators are cold")]);
    expect(ticket(s).quickReplies).toHaveLength(6); // five rooms, or somewhere else
    s = run([say("Bedroom"), say("The whole home", "topic.heating.bad")], s);
    expect(ticket(s)).toMatchObject({ status: "intake", draft: { ready: true, roomId: "bedroom", urgency: "urgent", needsGasCertificate: true } });
  });

  it("treats an unclear severity answer as urgent", () => {
    expect(ticket(run([open(LEAK), say("hmm not sure")])).draft).toMatchObject({ urgency: "urgent" });
  });

  it.each([
    ["The light in the hall doesn't work", "electrical"], ["I have no electricity", "electrical"], ["The smoke detector chirps every minute", "electrical"], ["De deurbel is kapot", "electrical"], ["Het licht in de gang doet het niet", "electrical"],
    ["The shower has no pressure", "plumbing"], ["The toilet keeps running", "plumbing"], ["Geen water in de keuken", "plumbing"], ["The boiler has no pressure", "heating"], ["De cv maakt lawaai", "heating"],
    ["The washing machine won't start", "general"], ["There are mice in the kitchen", "general"], ["Er zijn muizen in de keuken", "general"],
  ])("understands “%s”", (text, trade) => expect(ticket(run([open(text)])).draft).toMatchObject({ trade }));

  it("forgets what a discarded request was about", () => {
    const s = run([open("The lock of my front door is stuck"), [noor, { type: "ticket.discard", ticketId: "T-105" }]]);
    expect(ticket(s)).toMatchObject({ title: { k: "ticket.newTitle" }, draft: null, description: "" });
  });

  it("lets go of the room after asking twice, and passes on what was said", () => {
    const s = run([open("My radiators are cold"), say("over there"), say("near the shed"), say("Only part of it", "topic.heating.fine"), [noor, { type: "ticket.submit", ticketId: ID }]]);
    expect(ticket(s)).toMatchObject({ status: "awaiting_approval", roomId: undefined });
    expect(ticket(s).description).toContain("near the shed");
  });

  it("keeps what the renter wrote when they tap “Something is broken” or “It's dangerous”", () => {
    const vague = "The thingy next to the cooker went pop";
    expect(ticket(run([open("hello"), say(vague), say("Something is broken", "reply.broken")])).draft).toMatchObject({ description: vague });
    const s = run([open("hello"), say(vague), say("It's dangerous", "reply.danger")]);
    expect(ticket(s)).toMatchObject({ urgency: "emergency", acknowledged: false, description: vague, title: { k: "hazard.other.title" } });
  });

  it("passes the question on, not the hello before it", () => {
    const s = run([open("Hi"), say("Can I get a dog?"), say("Ask my manager", "reply.toManager")]);
    expect(ticket(s)).toMatchObject({ human: true, status: "awaiting_approval", description: "Can I get a dog?" });
  });

  it("asks again when it does not recognise the room", () => {
    const s = run([open("My radiators are cold"), say("over there")]);
    expect(last(s).text).toEqual({ k: "agent.askRoomAgain" });
  });

  it.each(["en", "nl"] as Lang[])("understands its own suggestions in %s", (lang) => {
    const reply = (i: number) => render(STARTERS[i] as Text, lang);
    expect(ticket(run([open(reply(0))])).draft).toMatchObject({ trade: "plumbing", roomId: "kitchen" });
    expect(ticket(run([open(reply(1))])).draft).toMatchObject({ trade: "heating" });
    expect(last(run([open(reply(2))])).text).toEqual({ k: "faq.1.a" });
    expect(ticket(run([open(reply(3))])).urgency).toBe("emergency");
  });

  it("answers from the knowledge base and closes when that solved it", () => {
    const s = run([open("How do I reset a tripped fuse?"), say("Thanks", "reply.solved")]);
    expect(ticket(s)).toMatchObject({ status: "closed" });
  });

  it("uses an answer the manager just added", () => {
    const s = run([[manager, { type: "entry.save", entry: { category: "Home", question: "Where do bikes go?", answer: "In the shed.", keywords: ["bike"] } }], open("Where can I park my bike?")]);
    expect(last(s).text).toBe("In the shed.");
  });

  it("raises urgency when things get worse, never lowers it", () => {
    let s = run([say("It is getting worse")], reported());
    expect(ticket(s).urgency).toBe("urgent");
    s = run([say("all fine now")], s);
    expect(ticket(s).urgency).toBe("urgent");
  });

  it("stays quiet while a person handles the chat, until it is handed back", () => {
    let s = run([[manager, { type: "ticket.reply", ticketId: ID, text: "Hi Noor" }], say("Hello")], reported());
    expect(last(s).from).toBe("tenant");
    s = run([[manager, { type: "ticket.handback", ticketId: ID }], say("Hello")], s);
    expect(last(s).from).toBe("agent");
  });

  it("refuses photos that are not small pictures", () => {
    const photo = (p: string) => () => run([[noor, { type: "ticket.start", text: "see photo", photo: p }]]);
    expect(photo("data:image/svg+xml;base64,PHN2Zz4=")).toThrow(WorkflowError);
    expect(photo("https://example.com/x.png")).toThrow(WorkflowError);
    expect(photo(`data:image/png;base64,${"A".repeat(500_000)}`)).toThrow(WorkflowError);
    expect(photo("data:image/png;base64,iVBORw0KGgo=")).not.toThrow();
  });
});

describe("dispatch", () => {
  const rank = (s: State, id = ID) => rankContractors(ticket(s, id), s.homes[0].at, s.contractors, NOW);

  it("applies hard rules before scoring", () => {
    const { candidates, excluded } = rank(run([open("I smell gas")]));
    expect(candidates.map((c) => c.contractor.id)).toEqual(["c2"]);
    expect(excluded.find((e) => e.contractor.id === "c6")?.reason).toEqual({ k: "why.clock" });
  });

  it("prefers someone already nearby, and the parts add up", () => {
    const { candidates } = rank(reported());
    expect(candidates[0].contractor.id).toBe("c1");
    expect(en(candidates[0].reasons[0])).toContain("Already nearby");
    for (const c of candidates) expect(c.score).toBe(Object.values(c.parts).reduce((a, b) => a + b, 0));
  });

  it("keeps newcomers neutral, and lets ratings count", () => {
    const [longRecord, newcomer] = ["c2", "c4"].map((id) => start().contractors.find((c) => c.id === id)!);
    expect(fixRate(longRecord)).toBeGreaterThan(fixRate(newcomer));
    expect(smoothRating(newcomer)).toBeLessThan(4.5);
    expect(quality({ ...longRecord, ratingSum: longRecord.ratingCount * 5 })).toBeGreaterThan(quality(longRecord));
  });

  it("leaves out archived contractors but keeps their history", () => {
    const s = run([[manager, { type: "contractor.archive", contractorId: "c1", archived: true }]], reported());
    expect(rank(s).candidates.map((c) => c.contractor.id)).not.toContain("c1");
    expect(ticket(s, "T-101").contractorId).toBe("c1");
    expect(s.bills.some((b) => b.contractorId === "c1")).toBe(true);
  });
});

describe("repair", () => {
  it("runs from report to verified repair with a rating", () => {
    const s = run([[noor, { type: "ticket.verify", ticketId: ID, solved: true, rating: 5 }]], done());
    expect(ticket(s)).toMatchObject({ status: "closed", rating: 5 });
    expect(s.contractors.find((c) => c.id === "c1")).toMatchObject({ visits: 49, firstTimeFixes: 44, ratingSum: 193, ratingCount: 42 });
    expect(billChecks(s, s.bills[0].id).every((c) => c.ok)).toBe(true);
  });

  it("only confirms a visit to the renter after the contractor accepts", () => {
    expect(ticket(offered()).messages.some((m) => en(m.text).startsWith("Confirmed"))).toBe(false);
    expect(en(last(accepted()).text)).toBe("Confirmed: De Vries Plumbing is coming Tuesday 19 Jan 2027, 13:00–17:00 for T-105.");
    expect(accepted().contractors.find((c) => c.id === "c1")?.freeSlots).not.toContain("1-pm");
  });

  it("returns a declined or withdrawn job to the manager", () => {
    const declined = run([[vries, { type: "job.decline", ticketId: ID }]], offered());
    expect(ticket(declined).status).toBe("awaiting_approval");
    // Not suggested any more, but a manager may ask again.
    expect(rankContractors(ticket(declined), undefined, declined.contractors, NOW).candidates.map((c) => c.contractor.id)).not.toContain("c1");
    expect(ticket(run([[manager, { type: "ticket.offer", ticketId: ID, contractorId: "c1" }]], declined)).status).toBe("offered");
    expect(ticket(run([[manager, { type: "ticket.withdraw", ticketId: ID }]], offered()))).toMatchObject({ status: "awaiting_approval", contractorId: undefined });
  });

  it("reopens when it is not solved, and that visit does not count as a first-time fix", () => {
    const s = run([[noor, { type: "ticket.verify", ticketId: ID, solved: false }]], done());
    expect(ticket(s)).toMatchObject({ status: "awaiting_approval", reopened: 1 });
    expect(s.contractors.find((c) => c.id === "c1")).toMatchObject({ visits: 49, firstTimeFixes: 43 });
    expect(billChecks(s, s.bills[0].id)[1].ok).toBe(false);
  });

  it("books an emergency within the hour, after a person took over", () => {
    const gas = run([open("I smell gas")]);
    expect(() => run([[manager, { type: "ticket.offer", ticketId: ID, contractorId: "c2" }]], gas)).toThrow("error.acknowledge");
    const s = run([[manager, { type: "ticket.acknowledge", ticketId: ID }], [manager, { type: "ticket.offer", ticketId: ID, contractorId: "c2" }]], gas);
    const c2: Actor = { role: "contractor", id: "c2" };
    expect(() => run([[c2, { type: "job.accept", ticketId: ID, slotId: "0-pm" }]], s)).toThrow("error.slot");
    expect(en(last(run([[c2, { type: "job.accept", ticketId: ID, slotId: "now" }]], s)).text)).toContain("within the hour");
  });

  it("frees the time slot when the manager closes a booked job", () => {
    const s = run([[manager, { type: "ticket.close", ticketId: ID, reason: "Duplicate" }]], accepted());
    expect(ticket(s).status).toBe("closed");
    expect(s.contractors.find((c) => c.id === "c1")?.freeSlots).toContain("1-pm");
  });

  it("refuses steps out of order", () => {
    expect(() => run([[noor, { type: "ticket.submit", ticketId: ID }]], run([open("My radiators are cold")]))).toThrow("error.notReady");
    expect(() => run([[manager, { type: "ticket.offer", ticketId: ID, contractorId: "c3" }]], reported())).toThrow("error.notEligible");
    expect(() => run([[vries, { type: "job.accept", ticketId: ID, slotId: "0-am" }]], offered())).toThrow("error.slot");
    expect(() => run([[noor, { type: "ticket.verify", ticketId: ID, solved: true }]], accepted())).toThrow("error.status");
    expect(() => run([[noor, { type: "ticket.verify", ticketId: ID, solved: true, rating: 9 }]], done())).toThrow("error.rating");
    expect(() => run([[vries, { type: "job.complete", ticketId: ID, note: "x", cents: -5, reference: "1" }]], accepted())).toThrow("error.amount");
  });

  it("does not mutate the previous state", () => {
    const before = reported();
    const copy = structuredClone(before);
    run([[manager, { type: "ticket.offer", ticketId: ID, contractorId: "c1" }]], before);
    expect(before).toEqual(copy);
  });
});

describe("invoices", () => {
  const ask = () => run([[noor, { type: "ticket.start", text: "Can you explain invoice F-2001?", invoiceId: "F-2001" }]]);
  const disputed = () => run([say("I think this is wrong", "reply.wrongInvoice"), say("Nobody told me about the service costs"), [noor, { type: "ticket.submit", ticketId: ID }]], ask());

  it("explains the lines and what changed", () => {
    const lines = last(ask()).steps!.map(en);
    expect(lines).toContain("Rent: €985.00");
    expect(lines).toContain("That's €22.50 more than the month before");
  });

  it("finds the latest invoice from a plain question in any language", () => {
    for (const q of ["Why did my rent go up?", "Waarom is mijn huur hoger?"]) expect(ticket(run([open(q)])).invoiceId).toBe("F-2001");
  });

  it("pauses reminders during a dispute, and closes the loop with an answer", () => {
    const s = disputed();
    expect(s.invoices[0].status).toBe("disputed");
    expect(() => run([[manager, { type: "invoice.remind", invoiceId: "F-2001" }]], s)).toThrow("error.disputed");
    const after = run([[manager, { type: "invoice.resolve", invoiceId: "F-2001", outcome: "corrected", answer: "You're right", correctionCents: 2250 }]], s);
    expect(after.invoices[0].status).toBe("open");
    expect(invoiceTotal(after.invoices[0])).toBe(98500 + 8650 + 7200 - 2250);
    expect(ticket(after).status).toBe("closed");
    expect(en(last(after).text)).toContain("You're right");
  });

  it("never offers an invoice question to a contractor", () => {
    expect(() => run([[manager, { type: "ticket.offer", ticketId: ID, contractorId: "c1" }]], disputed())).toThrow("error.status");
  });

  it("does not remind twice within three days, or about a paid invoice", () => {
    const remind: Step = [manager, { type: "invoice.remind", invoiceId: "F-2003" }];
    const s = run([remind]);
    expect(() => run([remind], s)).toThrow("error.reminded");
    expect(run([remind], s, "2027-01-17T10:00:00.000Z").invoices.find((i) => i.id === "F-2003")?.remindedAt).toHaveLength(2);
    expect(() => run([[manager, { type: "invoice.remind", invoiceId: "F-1901" }]])).toThrow("error.status");
  });

  it("flags bills above the estimate or with a number used before", () => {
    expect(en(billChecks(start(), "b2")[0].text)).toBe("€49.00 above the approved estimate");
    const s = run([[vries, { type: "job.complete", ticketId: ID, note: "x", cents: 12000, reference: "dv-2201" }]], accepted());
    expect(billChecks(s, s.bills[0].id)[2]).toMatchObject({ ok: false, text: { k: "check.duplicate" } });
  });
});

describe("invoices and availability people enter themselves", () => {
  const bill = (over: object = {}): Step => [manager, { type: "invoice.create", residentId: "r1", month: "2027-02", due: "2027-02-01", lines: [{ label: "Rent", cents: 98500 }], ...over }];

  it("creates an invoice the renter can see and question", () => {
    const s = run([bill()]);
    expect(viewFor(s, noor).invoices[0]).toMatchObject({ status: "open", due: "2027-02-01" });
    expect(viewFor(s, daan).invoices.some((i) => i.month === "2027-02")).toBe(false);
  });

  it.each([{ lines: [] }, { lines: [{ label: "Rent", cents: -1 }] }, { lines: [{ label: "Rent", cents: 0.5 }] }, { due: "2027-02-31" }, { due: "soon" }, { residentId: "r99" }])("refuses %j", (over) => {
    expect(() => run([bill(over)])).toThrow(WorkflowError);
  });

  it("keeps a booked time taken until the job is done", () => {
    const free = (s: State) => s.contractors.find((c) => c.id === "c1")!.freeSlots;
    const s = run([[vries, { type: "slots.save", slots: ["0-am", "1-pm", "nonsense"] }]], accepted());
    expect(free(s)).toEqual(["0-am"]);
    expect(free(run([[vries, { type: "job.complete", ticketId: ID, note: "Done", cents: 100, reference: "X" }]], s))).toContain("1-pm");
    expect(() => run([[noor, { type: "slots.save", slots: [] }]])).toThrow(WorkflowError);
  });
});

describe("onboarding", () => {
  it("previews every row and imports only valid ones", () => {
    const { rows } = previewImport(SAMPLE_CSV, start());
    expect(rows.map((r) => (r.problem ? r.problem.k : "ok"))).toEqual(["ok", "ok", "import.badEmail"]);
    expect(() => run([[manager, { type: "residents.import", rows: rows.map((r) => r.row) }]])).toThrow("error.import");
    const s = run([[manager, { type: "residents.import", rows: rows.slice(0, 2).map((r) => r.row) }]]);
    expect(s.residents).toHaveLength(9);
    expect(s.homes).toHaveLength(9);
  });

  it("reads semicolons, quotes and Windows line ends, and matches existing homes", () => {
    const csv = `Name;Email;Phone;Street;Number;Postal code;City;Lease start\r\n"Jansen; Kees ""KJ""";k@example.com;06;Molenpad;7;1016 GL;Waterstad;2027-03-01\r\n`;
    const { rows } = previewImport(csv, start());
    expect(rows[0]).toMatchObject({ problem: null, row: { name: 'Jansen; Kees "KJ"' } });
    expect(run([[manager, { type: "residents.import", rows: [rows[0].row] }]]).homes).toHaveLength(7);
  });

  it("explains files it cannot use", () => {
    expect(previewImport("name,email\nx,y", start()).error?.k).toBe("import.columns");
    expect(previewImport("", start()).error?.k).toBe("import.empty");
    const twice = SAMPLE_CSV.split("\n").slice(0, 2).concat(SAMPLE_CSV.split("\n")[1]).join("\n");
    expect(previewImport(twice, start()).rows[1].problem?.k).toBe("import.duplicate");
    expect(previewImport(SAMPLE_CSV.replace("2027-02-01", "2027-02-31"), start()).rows[0].problem?.k).toBe("import.badDate");
  });

  it("goes from imported to invited to active, and ends on moving out", () => {
    const tim: Actor = { role: "tenant", id: "r6" };
    const profile = { phone: "06", lang: "nl", contactBy: "email" } as const;
    expect(viewFor(start(), tim).homes).toHaveLength(0);
    expect(mayRun(start(), tim, { type: "onboarding.complete", ...profile })).toBe(false);
    let s = run([[manager, { type: "resident.invite", residentId: "r6" }]]);
    expect(mayRun(s, tim, { type: "ticket.start", text: "hi" })).toBe(false);
    s = run([[tim, { type: "onboarding.complete", ...profile }]], s);
    expect(mayRun(s, tim, { type: "ticket.start", text: "hi" })).toBe(true);
    s = run([[manager, { type: "resident.moveOut", residentId: "r6" }]], s);
    expect(viewFor(s, tim).tickets).toHaveLength(0);
    expect(viewFor(s, tim).homes[0].assets).toEqual([]);
    expect(mayRun(s, tim, { type: "ticket.start", text: "hi" })).toBe(false);
  });
});

describe("access", () => {
  it("shows renters only their own records", () => {
    const view = viewFor(reported(), daan);
    expect(view.residents.map((r) => r.id)).toEqual(["r2"]);
    expect(view.homes.map((h) => h.id)).toEqual(["h2"]);
    expect([...view.tickets, ...view.invoices, ...view.requests].every((x) => x.residentId === "r2")).toBe(true);
    expect(view.bills).toHaveLength(0);
    expect(view.contractors.every((c) => c.hourlyRate === 0 && c.visits === 0)).toBe(true);
    expect(JSON.stringify(view)).not.toContain("Noor");
  });

  it("shows a contractor the job, not the conversation, and contact details only after accepting", () => {
    const before = viewFor(offered(), vries);
    expect(before.residents).toHaveLength(0);
    expect(ticket(before).messages).toHaveLength(0);
    expect(before.invoices).toHaveLength(0);
    expect(before.contractors.map((c) => c.id)).toEqual(["c1"]);
    const after = viewFor(accepted(), vries);
    expect(after.residents).toMatchObject([{ id: "r1", email: "" }]);
    expect(viewFor(accepted(), { role: "contractor", id: "c2" }).tickets.some((t) => t.id === ID)).toBe(false);
  });

  it("blocks other people's tickets and other roles' commands", () => {
    const s = reported();
    const blocked: Step[] = [
      [daan, { type: "ticket.say", ticketId: ID, text: "hi" }],
      [daan, { type: "ticket.start", text: "hi", invoiceId: "F-2001" }],
      [noor, { type: "ticket.offer", ticketId: ID, contractorId: "c1" }],
      [noor, { type: "settings.save", settings: s.settings }],
      [vries, { type: "job.accept", ticketId: ID, slotId: "1-pm" }],
      [vries, { type: "bill.decide", billId: "b2", approved: true }],
      [manager, { type: "ticket.verify", ticketId: ID, solved: true }],
      [{ role: "tenant", id: "nobody" }, { type: "ticket.start", text: "hi" }],
      [manager, { type: "constructor" } as unknown as Command],
    ];
    for (const step of blocked) expect(() => run([step], s), step[1].type).toThrow("error.forbidden");
  });
});

describe("translations", () => {
  const rows = Object.entries({ ...core, ...ui, ...office, ...papers }) as [string, readonly string[]][];
  it("has a text in every language, with the same placeholders", () => {
    const names = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();
    for (const [key, row] of rows) {
      expect(row.every((x) => x.trim()), key).toBe(true);
      expect(new Set(row.map(names)).size, key).toBe(1);
    }
  });
  it("fills in nested values and formats money", () => {
    expect(render({ k: "slot.window", p: { day: { k: "day.0" }, time: "09:00" } }, "nl")).toBe("maandag 09:00");
    expect(render({ k: "check.overEstimate", p: { amount: "#eur:4900" } }, "nl").replace(/\s/g, " ")).toBe("€ 49,00 boven de goedgekeurde schatting");
  });
});
