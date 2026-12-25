import type { PoolClient } from "pg";
import { noticesFor } from "@/core/notices";
import { STATE_VERSION } from "@/core/seed";
import type { Settings, State } from "@/core/types";
import { WorkflowError } from "@/core/workflow";
import { queue } from "../mail";
import { inOrg } from "./pool";

const KINDS = ["homes", "residents", "contractors", "tickets", "leases", "invoices", "bills", "entries", "requests", "owners", "statements", "tasks"] as const;
type Loaded = { state: State; rev: number; pos: Map<string, number> };

async function load(db: PoolClient, org: string, lock: boolean): Promise<Loaded> {
  const head = await db.query<{ settings: Settings; seq: number; rev: string }>(`select settings, seq, rev from property_manager.orgs where id = $1 ${lock ? "for update" : ""}`, [org]);
  if (!head.rows[0]) throw new WorkflowError("error.forbidden");
  const { rows } = await db.query<{ kind: (typeof KINDS)[number]; id: string; pos: string; data: unknown }>("select kind, id, pos, data from property_manager.records where org_id = $1 order by pos", [org]);
  const lists = Object.fromEntries(KINDS.map((k) => [k, rows.filter((r) => r.kind === k).map((r) => r.data)])) as unknown as Pick<State, (typeof KINDS)[number]>;
  return {
    state: { version: STATE_VERSION, seq: head.rows[0].seq, settings: head.rows[0].settings, ...lists },
    rev: Number(head.rows[0].rev),
    pos: new Map(rows.map((r) => [`${r.kind}/${r.id}`, Number(r.pos)])),
  };
}

/** Writes only what changed. The core never edits in place, so a changed record is a new object. */
export async function save(db: PoolClient, org: string, before: State, after: State, pos = new Map<string, number>()) {
  for (const kind of KINDS) {
    if (before[kind] === after[kind]) continue;
    const old = new Map<string, unknown>(before[kind].map((x) => [x.id, x]));
    const places = [...old.keys()].map((id) => pos.get(`${kind}/${id}`) ?? 0);
    const firstOld = after[kind].findIndex((x) => old.has(x.id));
    let top = Math.min(0, ...places);
    let bottom = Math.max(0, ...places);
    const rows: { id: string; pos: number; data: unknown }[] = [];
    // New items at the front go above everything, the rest below. Walk the front backwards to keep its order.
    const front = firstOld < 0 ? [] : after[kind].slice(0, firstOld);
    for (const x of [...front].reverse()) rows.push({ id: x.id, pos: --top, data: x });
    for (const x of after[kind].slice(front.length)) if (!old.has(x.id)) rows.push({ id: x.id, pos: ++bottom, data: x });
      else if (old.get(x.id) !== x) rows.push({ id: x.id, pos: pos.get(`${kind}/${x.id}`) ?? 0, data: x });
    if (rows.length)
      await db.query(
        `insert into property_manager.records (org_id, kind, id, pos, data)
         select $1, $2, r.id, r.pos, r.data from jsonb_to_recordset($3::jsonb) as r (id text, pos bigint, data jsonb)
         on conflict (org_id, kind, id) do update set data = excluded.data`,
        [org, kind, JSON.stringify(rows)],
      );
    const kept = new Set(after[kind].map((x) => x.id));
    const gone = [...old.keys()].filter((id) => !kept.has(id));
    if (gone.length) await db.query("delete from property_manager.records where org_id = $1 and kind = $2 and id = any($3)", [org, kind, gone]);
  }
}

export const readState = (org: string) => inOrg(org, (db) => load(db, org, false));

export const readRev = (org: string) =>
  inOrg(org, async (db) => Number((await db.query<{ rev: string }>("select rev from property_manager.orgs where id = $1", [org])).rows[0]?.rev ?? -1));

/** One command at a time per organisation: the row lock makes the second one wait and see the first one's result. */
export const changeState = (org: string, who: { role: string; id: string }, what: { command: string; target?: string }, change: (state: State) => State) =>
  inOrg(org, async (db) => {
    const { state, rev, pos } = await load(db, org, true);
    const next = change(state);
    if (next === state) return { state, rev };
    await save(db, org, state, next, pos);
    await db.query("update property_manager.orgs set settings = $2, seq = $3, rev = rev + 1 where id = $1", [org, JSON.stringify(next.settings), next.seq]);
    await db.query("insert into property_manager.audit (org_id, role, person_id, command, target) values ($1, $2, $3, $4, $5)", [org, who.role, who.id, what.command, what.target ?? null]);
    await queue(db, org, noticesFor(state, next));
    return { state: next, rev: rev + 1 };
  });
