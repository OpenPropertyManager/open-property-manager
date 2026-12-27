import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import { scriptedAgent, type AgentInput, type HomeAgent } from "@/core/agent";
import { modelTrouble } from "@/core/overview";
import { initialState } from "@/core/seed";
import type { Actor, RepairDraft, State } from "@/core/types";
import { apply } from "@/core/workflow";
import { answer } from "../../e2e/fake-ai.mjs";
import { AgentInputSchema } from "./agent-input";
import { modelTurn, toTurn } from "./model-agent";

/** Whole conversations, where the model, the scripted agent and a person take over from each other. */
type Answer = Parameters<typeof toTurn>[0];
const noor: Actor = { role: "tenant", id: "r1" };
const NOW = "2027-01-13T10:00:00.000Z";
const blank: Answer = { ...(answer("hi") as Answer), reply: "Model: hello" };
const repair = (over: Partial<NonNullable<Answer["repair"]>> = {}): Answer => ({ ...(answer("shower") as Answer), repair: { ...(answer("shower") as Answer).repair!, ...over } });
const model = (a: Answer): HomeAgent => ({ by: "model", respond: (i) => toTurn(a, i) });
const failed: HomeAgent = { ...scriptedAgent, by: "failed" };

const start = (text: string, agent: HomeAgent = scriptedAgent) => apply(initialState(new Date(NOW)), { type: "ticket.start", text }, { actor: noor, now: NOW, agent });
const say = (s: State, text: string, agent: HomeAgent = scriptedAgent, choice?: string, now = NOW) => apply(s, { type: "ticket.say", ticketId: s.tickets[0].id, text, choice }, { actor: noor, now, agent });
const submit = (s: State) => apply(s, { type: "ticket.submit", ticketId: s.tickets[0].id }, { actor: noor, now: NOW });
const last = (s: State) => s.tickets[0].messages.at(-1)!;

describe("the model passes a question to a person", () => {
  it("shows the button that really does it, and sends the question", () => {
    let s = start("My tap drips", model(repair()));
    s = say(s, "And can I get a dog?", model(answer("dog") as Answer));
    expect(s.tickets[0].quickReplies).toContainEqual({ k: "reply.toManager" });
    s = say(s, "Ask my manager", scriptedAgent, "reply.toManager");
    expect(s.tickets[0]).toMatchObject({ status: "awaiting_approval", human: true, description: "Can I keep a dog?" });
  });
});

describe("after a request is sent", () => {
  const sent = () => submit(say(start("My shower drips", model(repair())), "a little", model(repair({ ready: true }))));

  it("never asks to send something that cannot be sent", () => {
    const s = say(sent(), "The bedroom window is broken too", model({ ...repair({ ready: true }), reply: "Check the request and send it." }));
    expect(last(s).text).toEqual({ k: "agent.addedNew", p: { id: "T-105" } });
    expect(s.tickets[0].draft).toBeNull();
  });

  it("still adds the amounts when it explains an invoice", () => {
    expect(last(say(sent(), "what is my invoice made of", model(answer("invoice") as Answer))).steps!.length).toBeGreaterThan(2);
  });
});

describe("the scripted agent takes over halfway", () => {
  it("asks how bad it is, instead of taking any message for the answer", () => {
    let s = say(start("My shower drips", model(repair())), "Will this cost me anything?", failed);
    expect(s.tickets[0].draft).toMatchObject({ urgency: "routine", ready: false, description: "The shower head keeps dripping" });
    expect(last(s)).toMatchObject({ text: { k: "topic.leak.ask" }, by: "failed" });
    s = say(s, "But what does it cost?", failed);
    expect(last(s).text).toEqual({ k: "agent.askSeverityAgain" });
    expect(s.tickets[0].quickReplies).toHaveLength(2);
    // Asked twice is enough: unclear counts as serious.
    expect(say(s, "Really, what does it cost?", failed).tickets[0].draft).toMatchObject({ urgency: "urgent", ready: true });
    expect(say(s, "x", failed, "topic.leak.fine").tickets[0].draft).toMatchObject({ urgency: "routine", ready: true });
  });

  it("keeps what the renter adds, and never lowers what the model called urgent", () => {
    let s = say(start("My shower drips", model(repair({ urgency: "urgent", why: "It spreads" }))), "It started yesterday", failed);
    expect((s.tickets[0].draft as RepairDraft).description).toContain("It started yesterday");
    s = say(s, "x", failed, "topic.leak.fine");
    expect(s.tickets[0].draft).toMatchObject({ urgency: "urgent", why: "It spreads", ready: true });
  });

  it.each(["electrical", "heating", "plumbing", "locks", "general"] as const)("has a question for %s", (trade) => {
    const s = say(start("My shower drips", model(repair({ trade }))), "Since today", failed);
    expect(JSON.stringify(last(s).text)).toMatch(/topic\.(leak|heating|power|lock|general)\.ask/);
  });

  it("never replaces the reason of a dispute", () => {
    const dispute: Answer = { ...blank, action: "dispute", invoice_id: "F-2001", dispute: { reason: "Charged twice", ready: true } };
    const s = say(start("My invoice is wrong", model(dispute)), "How long does it take?", model(blank));
    for (const text of ["ok thanks", "Is that normal?"]) expect(say(s, text, failed).tickets[0].draft).toMatchObject({ reason: "Charged twice", ready: true });
    expect(say(s, "Also in December", failed).tickets[0].draft).toMatchObject({ reason: "Charged twice. Also in December" });
  });

  it("does not drop a finished request after thanks", () => {
    const s = start("My shower drips", model(repair({ ready: true })));
    expect(say(s, "ok thanks", failed).tickets[0].draft).toMatchObject({ ready: true });
  });
});

describe("danger told in pieces", () => {
  it.each([
    ["There is a strange smell in the kitchen", "it is like gas", "gas"],
    ["Het stinkt in de keuken", "een beetje naar gas", "gas"],
    ["I have had a headache all day", "it started when the boiler came on", "carbon_monoxide"],
    ["Water drips from the ceiling", "right above the socket", "electric"],
  ])("%s / %s", (one, two, id) => {
    const s = say(start(one), two);
    expect(s.tickets.some((t) => t.urgency === "emergency" && JSON.stringify(t.title).includes(`hazard.${id}.title`) && String(t.description).includes(one))).toBe(true);
  });

  it.each([["no hot water in the shower", "two sockets are dead"], ["The tap drips", "The gas stove does not light"]])("not for two separate problems: %s / %s", (one, two) => {
    expect(say(start(one), two).tickets.every((t) => t.id !== "T-105" || t.urgency !== "emergency")).toBe(true);
  });

  it("raises the alarm once, and not for something said long ago", () => {
    const s = say(start("There is a strange smell in the kitchen"), "it is like gas");
    expect(last(say(s, "ok I am outside now")).tone).toBeUndefined();
    expect(last(say(start("There is a strange smell in the kitchen"), "like gas", scriptedAgent, undefined, "2027-01-13T12:00:00.000Z")).tone).toBeUndefined();
  });
});

describe("what the model receives", () => {
  afterEach(() => vi.unstubAllEnvs());
  const PNG = "data:image/png;base64,AAAA";
  async function sentToModel(over: Partial<AgentInput>, s = start("My shower drips", model(repair()))) {
    let got = "";
    const server = createServer((q, r) => { q.on("data", (c) => (got += c)); q.on("end", () => r.writeHead(400).end("{}")); });
    await new Promise<void>((r) => server.listen(0, r));
    vi.stubEnv("ANTHROPIC_BASE_URL", `http://localhost:${(server.address() as AddressInfo).port}`);
    vi.stubEnv("ANTHROPIC_API_KEY", "test");
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const input: AgentInput = { text: "hello", ticket: s.tickets[0], home: s.homes[0], resident: { ...s.residents[0], email: "", phone: "" }, entries: [], invoices: [], ...over };
    expect(AgentInputSchema.safeParse(JSON.parse(JSON.stringify(input))).data).toMatchObject({ text: input.text });
    await modelTurn(input);
    server.close();
    quiet.mockRestore();
    return JSON.parse(got).messages as { content: string & { type: string; text?: string }[] }[];
  }

  it("a photo without text, and a photo from earlier", async () => {
    expect((await sentToModel({ text: "📷", photo: PNG })).at(-1)!.content).toMatchObject([{ type: "image" }, { text: "[photo without text]" }]);
    expect((await sentToModel({ earlierPhoto: PNG })).at(-1)!.content).toMatchObject([{ text: "[photo the renter sent earlier]" }, { type: "image" }, { text: "hello" }]);
  });

  it("the status and visit of a sent request", async () => {
    const s = submit(start("My shower drips", model(repair({ ready: true }))));
    const ticket = { ...s.tickets[0], status: "accepted" as const, slotId: "1-am", visitOn: "2027-01-19" };
    const data = String((await sentToModel({ ticket }, s))[0].content);
    expect(data).toContain("a visit is booked");
    expect(data).toMatch(/"visit":"[^"]*09:00/);
  });
});

describe("managers hear when the model stops", () => {
  it("after two answers in a row without it, until it answers again", () => {
    let s = start("My shower drips", failed);
    expect(modelTrouble(s, NOW)).toBeNull();
    s = say(s, "Since today", { ...scriptedAgent, by: "limit" });
    expect(modelTrouble(s, NOW)).toBe("limit");
    expect(modelTrouble(s, "2027-01-15T10:00:00.000Z")).toBeNull();
    expect(modelTrouble(say(s, "hello", model(blank)), NOW)).toBeNull();
  });
  it("says nothing without a model", () => expect(last(start("My shower drips")).by).toBeUndefined());
});
