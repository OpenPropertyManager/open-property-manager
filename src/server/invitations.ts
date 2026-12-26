import { createHash, randomBytes, randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import type { PoolClient } from "pg";
import type { Contractor, Lang, Owner, Resident, Role } from "@/core/types";
import { WorkflowError } from "@/core/workflow";
import { auth, MIN_PASSWORD } from "./auth";
import { link, mailInvitation, officeLang } from "./mail";
import { pool, transaction } from "./db/pool";

const DAYS = 7;
const KIND = { tenant: "residents", contractor: "contractors", owner: "owners" } as const;
const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const cleanEmail = (e: unknown) => {
  const email = String(e ?? "").trim().toLowerCase();
  if (email.length > 160 || !EMAIL.test(email)) throw new WorkflowError("error.required");
  return email;
};

type Invitation = { org_id: string; role: Role; person_id: string; email: string | null };

/** Returns a link that works once, for 7 days. Only a hash is stored. A new link replaces the previous one. */
export async function createInvitation(org: string, role: Role, personId: string, email: string | null, lang: Lang = officeLang()) {
  const token = randomBytes(32).toString("base64url");
  await pool().query(
    `insert into property_manager.invitations (token_hash, org_id, role, person_id, email, expires_at)
     values ($1, $2, $3, $4, $5, now() + make_interval(days => $6))
     on conflict (org_id, role, person_id) do update set token_hash = excluded.token_hash, email = excluded.email, expires_at = excluded.expires_at`,
    [hash(token), org, role, personId, email, DAYS],
  );
  // Behind the #, so the token stays out of server logs and referrers.
  return link(`/invite#${token}`, lang);
}

/** A manager invites someone from their own organisation who has no account yet. */
export async function invitePerson(org: string, role: unknown, personId: unknown) {
  if ((role !== "tenant" && role !== "contractor" && role !== "owner") || typeof personId !== "string") throw new WorkflowError("error.required");
  const { rows } = await pool().query<{ data: Resident | Contractor | Owner }>("select data from property_manager.records where org_id = $1 and kind = $2 and id = $3", [org, KIND[role], personId]);
  const person = rows[0]?.data;
  if (!person) throw new WorkflowError("error.notFound");
  if ("status" in person ? person.status !== "invited" : person.archived) throw new WorkflowError("error.status");
  const { rowCount } = await pool().query("select 1 from property_manager.members where org_id = $1 and role = $2 and person_id = $3", [org, role, personId]);
  if (rowCount) throw new WorkflowError("error.emailTaken");
  const lang = "lang" in person ? person.lang : officeLang();
  if (!person.email) return { url: await createInvitation(org, role, personId, null, lang), mailed: false };
  const email = cleanEmail(person.email);
  const url = await createInvitation(org, role, personId, email, lang);
  const { rows: orgs } = await pool().query<{ name: string }>("select settings->>'orgName' as name from property_manager.orgs where id = $1", [org]);
  return { url, mailed: await mailInvitation(email, orgs[0].name, url, lang) };
}

/**
 * Is this address used by someone who still needs it? An account of a renter who moved out, or of an archived contractor or owner
 * of the same organisation, may be used again: the invitation then moves it to the new person.
 */
async function freeAccount(db: Pick<PoolClient, "query">, org: string, email: string): Promise<{ id?: string; taken: boolean }> {
  const { rows } = await db.query<{ id: string; free: boolean }>(
    `select u.id, coalesce(m.org_id = $1 and (r.data->>'status' = 'moved_out' or r.data->>'archived' = 'true'), false) as free
     from property_manager."user" u left join property_manager.members m on m.user_id = u.id
     left join property_manager.records r on r.org_id = m.org_id and r.id = m.person_id and r.kind = case m.role when 'tenant' then 'residents' when 'owner' then 'owners' when 'contractor' then 'contractors' end
     where lower(u.email) = $2`, [org, email]);
  return { id: rows[0]?.id, taken: Boolean(rows[0] && !rows[0].free) };
}

/** A colleague gets an own account with the rights of a manager. */
export async function inviteColleague(org: string, address: unknown) {
  const email = cleanEmail(address);
  if ((await freeAccount(pool(), org, email)).taken) throw new WorkflowError("error.emailTaken");
  const { rows } = await pool().query<{ name: string }>("select settings->>'orgName' as name from property_manager.orgs where id = $1", [org]);
  if (!rows[0]) throw new WorkflowError("error.notFound");
  const url = await createInvitation(org, "manager", `m-${randomUUID().slice(0, 8)}`, email);
  return { url, mailed: await mailInvitation(email, rows[0].name, url, officeLang()) };
}

const FIND = "select org_id, role, person_id, email from property_manager.invitations where token_hash = $1 and expires_at > now()";
async function find(db: Pick<PoolClient, "query">, token: unknown, lock = false) {
  const { rows } = typeof token === "string" ? await db.query<Invitation>(`${FIND} ${lock ? "for update" : ""}`, [hash(token)]) : { rows: [] };
  if (!rows[0]) throw new WorkflowError("auth.badInvite");
  return rows[0];
}

export async function previewInvitation(token: unknown) {
  const i = await find(pool(), token);
  const { rows } = await pool().query<{ name: string }>("select settings->>'orgName' as name from property_manager.orgs where id = $1", [i.org_id]);
  return { org: rows[0].name, role: i.role, email: i.email };
}

/** Creates the account, or sets a new password when the invitation is a reset for the same person. */
export async function acceptInvitation(token: unknown, password: unknown, givenEmail: unknown) {
  if (typeof password !== "string" || password.length < MIN_PASSWORD || password.length > 128) throw new WorkflowError("error.password");
  await find(pool(), token); // before the slow part, so a made-up link costs nothing
  const hashed = await hashPassword(password);
  const ctx = await auth().$context;
  return transaction(async (db) => {
    const i = await find(db, token, true);
    const email = i.email ?? cleanEmail(givenEmail);
    // The library writes outside this transaction, so claim the invitation first and use plain SQL for the account.
    await db.query("delete from property_manager.invitations where token_hash = $1", [hash(token as string)]);
    const setPassword = async (id: string) => {
      await db.query(`update property_manager.account set password = $2, "updatedAt" = now() where "userId" = $1 and "providerId" = 'credential'`, [id, hashed]);
      await db.query(`delete from property_manager.session where "userId" = $1`, [id]);
    };
    const member = await db.query<{ user_id: string; email: string }>(
      `select m.user_id, u.email from property_manager.members m join property_manager."user" u on u.id = m.user_id where m.org_id = $1 and m.role = $2 and m.person_id = $3`,
      [i.org_id, i.role, i.person_id],
    );
    if (member.rows[0]) {
      await setPassword(member.rows[0].user_id);
      return member.rows[0].email;
    }
    const known = await freeAccount(db, i.org_id, email);
    // Only when the manager sent the invitation to this address, not when someone typed it here.
    if (known.taken || (known.id && !i.email)) throw new WorkflowError("error.emailTaken");
    if (known.id) {
      await setPassword(known.id);
      await db.query("update property_manager.members set role = $2, person_id = $3 where user_id = $1", [known.id, i.role, i.person_id]);
      return email;
    }
    const makeId = (model: "user" | "account") => ctx.generateId({ model }) || randomBytes(16).toString("hex");
    const id = makeId("user");
    await db.query(`insert into property_manager."user" (id, name, email, "emailVerified", "createdAt", "updatedAt") values ($1, $2, $2, false, now(), now())`, [id, email]);
    await db.query(`insert into property_manager.account (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt") values ($1, $2, 'credential', $2, $3, now(), now())`, [makeId("account"), id, hashed]);
    await db.query("insert into property_manager.members (user_id, org_id, role, person_id) values ($1, $2, $3, $4)", [id, i.org_id, i.role, i.person_id]);
    return email;
  });
}
