import { viewFor } from "@/core/access";
import { scriptedAgent, type AgentInput, type AgentTurn, type HomeAgent } from "@/core/agent";
import { invoicesOf } from "@/core/rent";
import { detectHazardIn } from "@/core/safety";
import { STATE_VERSION } from "@/core/records";
import { initialState } from "@/core/seed";
import type { Actor, Command, State } from "@/core/types";
import { apply } from "@/core/workflow";
import type { Key } from "@/i18n/catalog";

export type Session =
  | { mode: "demo"; model: string | null }
  | { mode: "live"; mail: boolean; payments: boolean; /** Emails that keep failing, for managers. */ stuck: number; model: string | null; actor: Actor | null };

export class AppError extends Error {
  constructor(readonly key: Key) {
    super(key);
  }
}

const STORE = "property-manager-demo";
const ACTOR = "property-manager-actor";
const FIRST: Actor = { role: "tenant", id: "r1" };

/** The browser's own storage. Null when the browser blocks it: the demo then lasts until the page closes. */
const box = () => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

/** Saved records have every list the app expects. */
const whole = (saved: State, fresh: State) =>
  saved?.version === STATE_VERSION && (Object.keys(fresh) as (keyof State)[]).every((k) => typeof saved[k] === typeof fresh[k] && saved[k] !== null && Array.isArray(saved[k]) === Array.isArray(fresh[k]));

export const demoStorage = {
  load(): State {
    const fresh = initialState();
    try {
      const saved = JSON.parse(box()?.getItem(STORE) ?? "null") as State | null;
      if (saved && whole(saved, fresh)) return saved;
    } catch {
      // Unreadable data: start fresh.
    }
    return fresh;
  },
  save(state: State) {
    try {
      box()?.setItem(STORE, JSON.stringify(state));
    } catch {
      throw new AppError("error.storage");
    }
  },
  saved: () => Boolean(box()?.getItem(STORE)),
  /** Forgets everything, so there is always room to start over. */
  reset(): State {
    box()?.removeItem(STORE);
    box()?.removeItem(ACTOR);
    return initialState();
  },
  /** Who this is. Someone who isn't in the records becomes the first renter. */
  person(actor: Actor | null, state: State): Actor {
    const people = { tenant: state.residents, contractor: state.contractors, owner: state.owners, manager: [{ id: "m1" }] };
    return actor && Object.hasOwn(people, actor.role) && people[actor.role].some((p) => p.id === actor.id) ? actor : FIRST;
  },
  loadActor(state: State): Actor {
    try {
      return demoStorage.person(JSON.parse(box()?.getItem(ACTOR) ?? "null") as Actor | null, state);
    } catch {
      return FIRST;
    }
  },
  saveActor(actor: Actor) {
    try {
      box()?.setItem(ACTOR, JSON.stringify(actor));
    } catch {
      // Not important enough to interrupt anyone.
    }
  },
  key: STORE,
};

async function askModel(input: AgentInput): Promise<HomeAgent> {
  try {
    const res = await fetch("/api/agent", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) return { ...scriptedAgent, by: res.status === 429 ? "limit" : "failed" };
    const turn = (await res.json()) as AgentTurn;
    return { by: "model", respond: () => turn };
  } catch {
    return { ...scriptedAgent, by: "failed" };
  }
}

/** Runs a command in the browser. Safety rules come first and never wait for a model. */
export async function runDemo(read: () => State, actor: Actor, command: Command, live: boolean): Promise<State> {
  let agent: HomeAgent = scriptedAgent;
  const talking = command.type === "ticket.start" || command.type === "ticket.say";
  if (live && talking && command.choice !== "reply.solved" && command.choice !== "reply.toManager") {
    const state = read();
    const ticket = command.type === "ticket.say" ? state.tickets.find((t) => t.id === command.ticketId) : undefined;
    const resident = state.residents.find((r) => r.id === actor.id);
    const home = state.homes.find((h) => h.id === resident?.homeId);
    const text = command.text.trim() || (command.photo ? "📷" : "");
    if (resident && home && text && !ticket?.human && !detectHazardIn(ticket?.messages ?? [], text, new Date().toISOString()))
      agent = await askModel({
        text,
        earlierPhoto: command.photo ? undefined : ticket?.messages.findLast((m) => m.photo)?.photo,
        choice: command.choice,
        photo: command.photo,
        ticket: ticket ? { ...ticket, messages: ticket.messages.slice(-20).map((m) => ({ ...m, photo: undefined })) } : { id: "", status: "intake", draft: null, invoiceId: command.type === "ticket.start" ? command.invoiceId : undefined, messages: [] },
        home: { ...home, planImage: undefined },
        resident: { ...resident, email: "", phone: "" },
        entries: state.entries.slice(0, 60),
        invoices: invoicesOf(state, resident.id).slice(0, 24),
      });
  }
  const next = apply(read(), command, { actor, now: new Date().toISOString(), agent });
  demoStorage.save(next);
  return next;
}

export const demoView = viewFor;

export async function call<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, headers: { "content-type": "application/json", ...init?.headers } });
  } catch {
    throw new AppError("error.unknown");
  }
  const body = (await res.json().catch(() => null)) as (T & { error?: Key }) | null;
  if (!res.ok || !body) throw new AppError(body?.error ?? "error.unknown");
  return body;
}
