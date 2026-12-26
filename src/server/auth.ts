import { betterAuth, type BetterAuthOptions } from "better-auth";
import { Kysely, PostgresDialect } from "kysely";
import type { Actor } from "@/core/types";
import { pool } from "./db/pool";

export const MIN_PASSWORD = 10;

export function authOptions() {
  const secret = process.env.BETTER_AUTH_SECRET ?? "";
  if (secret.length < 32) throw new Error("BETTER_AUTH_SECRET must be at least 32 characters. Make one with: openssl rand -base64 32");
  if (!process.env.APP_URL) throw new Error("APP_URL is required with DATABASE_URL, for example https://homes.example.com");
  return {
    secret,
    baseURL: process.env.APP_URL,
    database: { db: new Kysely({ dialect: new PostgresDialect({ pool: pool() }) }), type: "postgres", schemaName: "property_manager" },
    // Accounts only come from an invitation.
    emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: MIN_PASSWORD },
    session: { expiresIn: 60 * 60 * 24 * 14, updateAge: 60 * 60 * 24 },
    rateLimit: { enabled: true, storage: "database", window: 60, max: 60, customRules: { "/sign-in/email": { window: 60, max: Number(process.env.SIGN_IN_LIMIT) || 8 } } },
    telemetry: { enabled: false },
  } satisfies BetterAuthOptions;
}

const create = () => betterAuth(authOptions());
let shared: ReturnType<typeof create> | undefined;
export const auth = () => (shared ??= create());

export type Member = { userId: string; org: string; actor: Actor };

/** The signed-in person, from the database on every request, so losing access works immediately. */
export async function memberOf(req: Request): Promise<Member | null> {
  const session = await auth().api.getSession({ headers: req.headers });
  if (!session) return null;
  const { rows } = await pool().query<{ org_id: string; role: Actor["role"]; person_id: string }>(
    `select m.org_id, m.role, m.person_id from property_manager.members m
     left join property_manager.records r on r.org_id = m.org_id and r.id = m.person_id and r.kind = case m.role when 'tenant' then 'residents' when 'owner' then 'owners' else 'contractors' end
     where m.user_id = $1 and (m.role = 'manager'
       or (m.role = 'tenant' and r.data->>'status' in ('invited', 'active', 'moved_out'))
       or (m.role in ('contractor', 'owner') and r.data->>'archived' = 'false'))`,
    [session.user.id],
  );
  return rows[0] ? { userId: session.user.id, org: rows[0].org_id, actor: { role: rows[0].role, id: rows[0].person_id } } : null;
}
