import { viewFor } from "@/core/access";
import { scriptedAgent, type AgentInput, type AgentTurn } from "@/core/agent";
import { invoicesOf } from "@/core/rent";
import { detectHazard } from "@/core/safety";
import { initialState, STATE_VERSION } from "@/core/seed";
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

export const demoStorage = {
  load(): State {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? "null") as State | null;
      if (saved?.version === STATE_VERSION) return saved;
    } catch {
      // Unreadable data: start fresh.
    }
    return initialState();
  },
  save(state: State) {
    try {
      localStorage.setItem(STORE, JSON.stringify(state));
    } catch {
      throw new AppError("error.storage");
    }
  },
  loadActor(): Actor {
    try {
      const a = JSON.parse(localStorage.getItem(ACTOR) ?? "null") as Actor | null;
      if (a?.role && a.id) return a;
    } catch {
      // fall through
    }
    return { role: "tenant", id: "r1" };
  },
  saveActor(actor: Actor) {
    try {
      localStorage.setItem(ACTOR, JSON.stringify(actor));
    } catch {
      // Not important enough to interrupt anyone.
    }
  },
  key: STORE,
};

async function askModel(input: AgentInput): Promise<AgentTurn | null> {
  try {
    const res = await fetch("/api/agent", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(25_000),
    });
    return res.ok ? ((await res.json()) as AgentTurn) : null;
  } catch {
    return null;
  }
}

/** Runs a command in the browser. Safety rules come first and never wait for a model. */
export async function runDemo(read: () => State, actor: Actor, command: Command, live: boolean): Promise<State> {
  let turn: AgentTurn | null = null;
  const talking = command.type === "ticket.start" || command.type === "ticket.say";
  if (live && talking && command.choice !== "reply.solved" && !detectHazard(command.text)) {
    const state = read();
    const ticket = command.type === "ticket.say" ? state.tickets.find((t) => t.id === command.ticketId) : undefined;
    const resident = state.residents.find((r) => r.id === actor.id);
    const home = state.homes.find((h) => h.id === resident?.homeId);
    if (resident && home && !ticket?.human)
      turn = await askModel({
        text: command.text,
        choice: command.choice,
        photo: command.photo,
        ticket: ticket ? { ...ticket, messages: ticket.messages.slice(-20).map((m) => ({ ...m, photo: undefined })) } : { id: "", status: "intake", draft: null, invoiceId: command.type === "ticket.start" ? command.invoiceId : undefined, messages: [] },
        home: { ...home, planImage: undefined },
        resident: { ...resident, email: "", phone: "" },
        entries: state.entries.slice(0, 60),
        invoices: invoicesOf(state, resident.id).slice(0, 24),
      });
  }
  const next = apply(read(), command, { actor, now: new Date().toISOString(), agent: turn ? { respond: () => turn } : scriptedAgent });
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
