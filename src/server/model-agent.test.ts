import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentInput } from "@/core/agent";
import { initialState } from "@/core/seed";
import type { Actor } from "@/core/types";
import { apply } from "@/core/workflow";
import { answer, server } from "../../e2e/fake-ai.mjs";
import { AgentInputSchema } from "./agent-input";
import { mayUseModel } from "./limits";
import { modelTurn, toTurn } from "./model-agent";

const state = initialState(new Date("2027-01-13T10:00:00.000Z"));
const input = (text: string, over: Partial<AgentInput["ticket"]> = {}): AgentInput => ({
  text, ticket: { id: "T-1", status: "intake", draft: null, messages: [], ...over },
  home: state.homes[0], resident: { ...state.residents[0], email: "", phone: "" }, entries: state.entries, invoices: state.invoices.filter((i) => i.residentId === "r1"),
});
type Answer = Parameters<typeof toTurn>[0];
const from = (text: string) => answer(text) as Answer;

beforeAll(async () => {
  await new Promise<void>((r) => server.listen(0, r));
  vi.stubEnv("ANTHROPIC_BASE_URL", `http://localhost:${(server.address() as AddressInfo).port}`);
  vi.stubEnv("ANTHROPIC_API_KEY", "test");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterAll(() => {
  server.close();
  vi.unstubAllEnvs();
});

describe("model agent", () => {
  it("turns a model answer into a draft", async () => {
    expect(await modelTurn(input("My shower drips"))).toMatchObject({ text: "Model: How bad is it?", draft: { kind: "repair", roomId: "bathroom", ready: false } });
  });

  it.each(["overloaded", "nonsense", "declined"])("hands over to the scripted agent: %s", async (text) => {
    expect(await modelTurn(input(text))).toBeNull();
  });

  it("is off without a key", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect(await modelTurn(input("hello"))).toBeNull();
    vi.stubEnv("ANTHROPIC_API_KEY", "test");
  });

  it("never accepts a room, invoice or readiness the app does not know", () => {
    const wrongRoom = from("little");
    wrongRoom.repair!.room_id = "attic";
    expect(toTurn(wrongRoom, input("x"))).toMatchObject({ text: { k: "agent.askRoom" }, draft: { ready: false } });
    const other = { ...from("hi"), action: "dispute" as const, invoice_id: "F-2004", dispute: { reason: "wrong", ready: true } };
    expect(toTurn(other, input("x")).draft).toBeNull(); // someone else's invoice
    expect(toTurn({ ...other, invoice_id: "F-1901" }, input("x")).draft).toBeNull(); // already paid
    expect(toTurn({ ...other, invoice_id: "F-2001" }, input("x")).draft).toMatchObject({ kind: "dispute", ready: true });
  });

  it("takes invoice amounts from the app and gas certification from the trade", () => {
    expect(toTurn(from("invoice"), input("x")).steps!.length).toBeGreaterThan(2);
    const heating = from("little");
    heating.repair!.trade = "heating";
    expect(toTurn(heating, input("x")).draft).toMatchObject({ needsGasCertificate: true });
  });

  it("keeps what was collected when the renter asks something in between", () => {
    const draft = toTurn(from("little"), input("x")).draft;
    expect(toTurn(from("hi"), input("x", { draft })).draft).toMatchObject({ roomId: "bathroom", ready: false });
  });

  it("can add an alarm with the fixed instructions, and cannot remove one", () => {
    const noor: Actor = { role: "tenant", id: "r1" };
    const talk = (text: string, a: Answer) => apply(state, { type: "ticket.start", text }, { actor: noor, now: "2027-01-13T10:00:00.000Z", agent: { respond: (i) => toTurn(a, i) } }).tickets[0];
    const added = talk("an odd smell near the stove", from("odd smell"));
    expect(added).toMatchObject({ urgency: "emergency", status: "awaiting_approval" });
    expect(added.messages.at(-1)).toMatchObject({ tone: "danger" });
    expect(talk("I smell gas", from("hi"))).toMatchObject({ urgency: "emergency" });
  });
});

describe("model endpoint input", () => {
  it("accepts what the browser sends and refuses the rest", () => {
    const good = JSON.parse(JSON.stringify(input("hello")));
    expect(AgentInputSchema.safeParse(good).success).toBe(true);
    expect(AgentInputSchema.safeParse({ ...good, text: "x".repeat(1001) }).success).toBe(false);
    expect(AgentInputSchema.safeParse({ ...good, resident: { ...good.resident, email: "a@b.nl" } }).success).toBe(false);
    expect(AgentInputSchema.safeParse({ ...good, photo: "https://example.com/a.png" }).success).toBe(false);
  });
});

describe("spending limits", () => {
  beforeEach(() => {
    vi.stubEnv("AI_VISITOR_LIMIT", "2");
    vi.stubEnv("AI_DAILY_LIMIT", "3");
  });
  it("limits each visitor and everyone together", () => {
    const t = Date.UTC(2030, 0, 1);
    expect([mayUseModel("a", t), mayUseModel("a", t), mayUseModel("a", t)]).toEqual([true, true, false]);
    expect([mayUseModel("b", t), mayUseModel("c", t)]).toEqual([true, false]);
    expect(mayUseModel("c", t + 864e5)).toBe(true);
  });
});
