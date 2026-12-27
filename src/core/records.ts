import type { State } from "./types";

/** Goes up when saved data of an earlier version can no longer be read. */
export const STATE_VERSION = 11;

/** Every list, empty. Add a new kind of record here, in the types and in src/server/db. */
export const NO_RECORDS = {
  homes: [], residents: [], contractors: [], tickets: [], leases: [], invoices: [], bills: [], entries: [], requests: [], owners: [], statements: [], tasks: [],
  documents: [], templates: [], inspections: [], settlements: [],
} satisfies Omit<State, "version" | "seq" | "settings">;
