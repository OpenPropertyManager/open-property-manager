import { describe, expect, it } from "vitest";
import { viewFor } from "@/core/access";
import { initialState } from "@/core/seed";
import type { Role, State } from "@/core/types";
import { RIGHTS, ROLES } from "./rights";

/** The list on the settings page is a promise: it has to match what each role really receives. */
describe("what each role may do, as shown in the settings", () => {
  const state = initialState();
  const owner = state.owners.find((o) => state.homes.some((h) => h.ownerId === o.id))!;
  const contractor = state.bills[0].contractorId;
  state.statements = [{ id: "S-1", ownerId: owner.id, month: "2026-01", at: "2026-02-01T00:00:00Z", lines: [] }];
  const id: Record<Role, string> = { manager: "m1", tenant: "r1", owner: owner.id, contractor };
  const records: Partial<Record<(typeof RIGHTS)[number][0], (s: State) => unknown[]>> = {
    repairs: (s) => s.tickets, homes: (s) => s.homes, people: (s) => s.residents.filter((r) => r.email), leases: (s) => s.leases, bills: (s) => s.bills,
    documents: (s) => [...s.documents, ...s.inspections], statements: (s) => s.statements, planning: (s) => s.contractors.filter((c) => c.freeSlots.length || c.planned.length),
  };
  for (const [area, levels] of RIGHTS) {
    const list = records[area];
    if (list) it(area, () => ROLES.forEach((role, i) => expect(list(viewFor(state, { role, id: id[role] })).length > 0, role).toBe(levels[i] !== "none")));
  }
});
