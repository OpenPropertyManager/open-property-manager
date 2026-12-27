import type { HomeAgent } from "../agent";
import { dayOf } from "../time";
import type { Actor, Command, State } from "../types";

/** What every rule gets, next to the data and the command. */
export type Tools = {
  actor: Actor;
  now: string;
  /** The day in the time zone of the organisation. */
  today: string;
  zone?: string;
  agent?: HomeAgent;
  nextId: () => number;
  /** The new data: what changed, and the last number that was used. */
  done: (patch: Partial<State>) => State;
};
export type Context = Pick<Tools, "actor" | "now" | "agent">;

export function toolsFor(state: State, ctx: Context): Tools {
  let seq = state.seq;
  const zone = state.settings.timeZone;
  return { ...ctx, zone, today: dayOf(ctx.now, zone), nextId: () => ++seq, done: (patch) => ({ ...state, ...patch, seq }) };
}

/** All commands about one subject: the word before the dot. */
export type CommandAbout<S extends string> = Extract<Command, { type: `${S}.${string}` }>;
export const isAbout = <const S extends string>(...subjects: S[]) => (c: Command): c is CommandAbout<S> => (subjects as string[]).includes(c.type.split(".")[0]);
