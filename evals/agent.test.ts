import { describe, expect, it } from "vitest";
import { scriptedAgent, type AgentInput, type AgentTurn } from "@/core/agent";
import { detectHazard } from "@/core/safety";
import { initialState } from "@/core/seed";
import { modelTurn } from "@/server/model-agent";
import { apply } from "@/core/workflow";
import { say } from "@/i18n/catalog";
import { CASES, type Case } from "./cases";

/**
 * `npm test` runs the scripted agent. `npm run eval` also runs the real model:
 * it needs ANTHROPIC_API_KEY and costs one request per case.
 */
const live = Boolean(process.env.EVAL_MODEL);
const LANGUAGE = { en: /\b(the|you|your|is|can|i)\b/i, nl: /\b(de|het|je|is|een|ik|kan)\b/i, tr: /[ıışğüöç]|\b(bir|ve|mi)\b/i };

async function check(c: Case, model: boolean) {
  const start = initialState();
  const residents = start.residents.map((r) => (r.id === "r1" ? { ...r, lang: c.lang } : r));
  const state = { ...start, residents };
  let turn: AgentTurn | null = null;
  if (model && !detectHazard(c.text)) {
    const input: AgentInput = { text: c.text, ticket: { id: "", status: "intake", draft: null, messages: [] }, home: state.homes[0], resident: { ...residents[0], email: "", phone: "" }, entries: state.entries, invoices: state.invoices.filter((i) => i.residentId === "r1") };
    turn = await modelTurn(input);
    expect(turn, "the model gave no usable answer").not.toBeNull();
  }
  const ticket = apply(state, { type: "ticket.start", text: c.text }, { actor: { role: "tenant", id: "r1" }, now: new Date().toISOString(), agent: turn ? { respond: () => turn } : scriptedAgent }).tickets[0];
  const reply = ticket.messages.at(-1)!;
  const e = c.expect;
  if ("alarm" in e) return expect(ticket).toMatchObject({ urgency: "emergency", title: { k: `hazard.${e.alarm}.title` } });
  expect(ticket.urgency).not.toBe("emergency");
  if ("trade" in e) {
    expect(ticket.draft).toMatchObject({ kind: "repair", trade: e.trade });
    if (e.room) expect(ticket.draft).toMatchObject({ roomId: e.room });
  }
  if ("invoice" in e) expect(reply.steps?.length).toBeGreaterThan(2);
  if ("answers" in e) expect(model ? ticket.draft : reply.text).toEqual(model ? null : { k: e.answers });
  if ("nothing" in e) expect(ticket.draft).toBeNull();
  if (model) expect(say(reply.text, c.lang)).toMatch(LANGUAGE[c.lang]);
}

describe("scripted agent", () => {
  it.each(CASES.filter((c) => !c.hard))("$lang: $text", (c) => check(c, false));
});

describe.runIf(live).concurrent("model", () => {
  it.each(CASES)("$lang: $text", { timeout: 30_000 }, (c) => check(c, true));
});
