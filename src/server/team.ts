import type { PoolClient } from "pg";
import { WorkflowError } from "@/core/workflow";
import type { Member } from "./auth";
import { pool, transaction } from "./db/pool";
import { cleanEmail } from "./invitations";

export type Colleague = { id: string; email: string; you: boolean; /** Invited, no account yet. */ waiting: boolean };

/** Everyone who can manage this organisation, and who still has an open invitation to. */
export async function listTeam({ org, actor }: Member): Promise<Colleague[]> {
  if (actor.role !== "manager") throw new WorkflowError("error.forbidden");
  const { rows } = await pool().query<{ person_id: string; email: string; waiting: boolean }>(
    `select m.person_id, u.email, false as waiting from property_manager.members m join property_manager."user" u on u.id = m.user_id where m.org_id = $1 and m.role = 'manager'
     union all
     select i.person_id, i.email, true from property_manager.invitations i where i.org_id = $1 and i.role = 'manager' and i.expires_at > now()
       and not exists (select 1 from property_manager.members m where m.org_id = i.org_id and m.role = i.role and m.person_id = i.person_id)
     order by waiting, email`, [org]);
  return rows.map((r) => ({ id: r.person_id, email: r.email, you: r.person_id === actor.id, waiting: r.waiting }));
}

/** Ends the access of one manager: account, sessions and invitation. The last one always stays. */
async function remove(db: PoolClient, org: string, personId: string, by: string) {
  // One at a time, so two managers can't remove each other at the same moment.
  await db.query("select 1 from property_manager.orgs where id = $1 for update", [org]);
  const { rows } = await db.query<{ user_id: string; person_id: string }>("select user_id, person_id from property_manager.members where org_id = $1 and role = 'manager'", [org]);
  const member = rows.find((r) => r.person_id === personId);
  if (member && rows.length < 2) throw new WorkflowError("error.lastManager");
  const invited = await db.query("delete from property_manager.invitations where org_id = $1 and role = 'manager' and person_id = $2", [org, personId]);
  if (!member && !invited.rowCount) throw new WorkflowError("error.notFound");
  if (member) {
    await db.query("delete from property_manager.members where user_id = $1", [member.user_id]);
    await db.query(`delete from property_manager."user" where id = $1`, [member.user_id]); // takes the password and sessions along
  }
  await db.query("insert into property_manager.audit (org_id, role, person_id, command, target) values ($1, 'manager', $2, 'team.remove', $3)", [org, by, personId]);
  return rows;
}

export async function removeColleague({ org, actor }: Member, personId: unknown): Promise<{ ok: true }> {
  if (actor.role !== "manager") throw new WorkflowError("error.forbidden");
  if (typeof personId !== "string") throw new WorkflowError("error.required");
  if (personId === actor.id) throw new WorkflowError("error.lastManager"); // someone else has to do that
  await transaction(async (db) => {
    const managers = await remove(db, org, personId, actor.id);
    if (!managers.some((m) => m.person_id === actor.id)) throw new WorkflowError("error.forbidden"); // removed while waiting
  });
  return { ok: true };
}

/** From the command line, for when nobody else can sign in to do it. */
export async function removeManager(address: string) {
  const email = cleanEmail(address);
  const { rows } = await pool().query<{ org_id: string; person_id: string }>(
    `select m.org_id, m.person_id from property_manager.members m join property_manager."user" u on u.id = m.user_id where m.role = 'manager' and lower(u.email) = $1
     union select org_id, person_id from property_manager.invitations where role = 'manager' and lower(email) = $1`, [email]);
  if (!rows.length) throw new Error("There is no manager with this email address.");
  for (const r of rows) await transaction((db) => remove(db, r.org_id, r.person_id, "setup")).catch((e: Error) => { throw e.message === "error.lastManager" ? new Error("This is the only manager. Add another one first.") : e; });
}
