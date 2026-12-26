export type Level = "all" | "own" | "view" | "none";
export const ROLES = ["manager", "tenant", "owner", "contractor"] as const;

/** What the settings page tells people, in the order of ROLES. The rules are in src/core/access.ts; rights.test.ts compares the two. */
export const RIGHTS = [
  ["repairs", ["all", "own", "view", "own"]],
  ["homes", ["all", "view", "view", "view"]],
  ["people", ["all", "own", "none", "none"]],
  ["leases", ["all", "view", "view", "none"]],
  ["invoices", ["all", "own", "view", "none"]],
  ["bills", ["all", "none", "none", "own"]],
  ["documents", ["all", "own", "none", "none"]],
  ["statements", ["all", "none", "view", "none"]],
  ["planning", ["all", "none", "none", "own"]],
  ["settings", ["all", "none", "none", "none"]],
] as const satisfies readonly [string, readonly Level[]][];
