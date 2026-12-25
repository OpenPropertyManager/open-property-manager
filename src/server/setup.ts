import { randomUUID } from "node:crypto";
import { getMigrations } from "better-auth/db/migration";
import { initialState } from "@/core/seed";
import type { Role, State } from "@/core/types";
import { authOptions } from "./auth";
import { pool, transaction } from "./db/pool";
import { save } from "./db/store";
import { cleanEmail, createInvitation } from "./invitations";

/** Creates or updates the tables. Safe to run on every release, also by two servers at once. */
export async function migrate(schema: string) {
  await transaction(async (db) => {
    await db.query("select pg_advisory_xact_lock(727274)");
    await db.query(schema);
  });
  await (await getMigrations(authOptions())).runMigrations();
}

/** A new organisation: the starter knowledge base, and no people or homes. */
export async function createOrg(name: string, email: string, from?: State) {
  const id = randomUUID();
  const seed = initialState();
  const empty: State = { ...seed, homes: [], residents: [], contractors: [], tickets: [], leases: [], invoices: [], bills: [], entries: [], requests: [], owners: [], statements: [], tasks: [] };
  const start: State = from ?? { ...empty, entries: seed.entries, settings: { orgName: name, email, phone: "-", address: "-" } };
  await transaction(async (db) => {
    await db.query("insert into property_manager.orgs (id, settings, seq) values ($1, $2, $3)", [id, JSON.stringify(start.settings), start.seq]);
    await save(db, id, empty, start);
  });
  return id;
}

/** A link for a manager: the first one of a new organisation, or an extra one. */
export async function inviteManager(org: string, email: string) {
  const { rowCount } = await pool().query("select 1 from property_manager.orgs where id = $1", [org]);
  if (!rowCount) throw new Error("There is no organisation with this id.");
  return createInvitation(org, "manager", `m-${randomUUID().slice(0, 8)}`, cleanEmail(email));
}

/** For someone who lost their password: a link that sets a new one for the same account. */
export async function resetLink(email: string) {
  const { rows } = await pool().query<{ org_id: string; role: Role; person_id: string }>(
    `select m.org_id, m.role, m.person_id from property_manager.members m join property_manager."user" u on u.id = m.user_id where lower(u.email) = $1`, [cleanEmail(email)]);
  if (!rows[0]) throw new Error("There is no account with this email address.");
  return createInvitation(rows[0].org_id, rows[0].role, rows[0].person_id, cleanEmail(email));
}
