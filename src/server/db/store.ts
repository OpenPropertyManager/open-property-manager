import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { FILE_URL } from "@/core/access";
import { noticesFor } from "@/core/notices";
import { NO_RECORDS, STATE_VERSION } from "@/core/seed";
import type { Message, Settings, State } from "@/core/types";
import { WorkflowError } from "@/core/workflow";
import { typeOf } from "../file-type";
import { queue } from "../mail";
import { json } from "./json";
import { inOrg } from "./pool";

const KINDS = Object.keys(NO_RECORDS) as (keyof typeof NO_RECORDS)[];
type Kind = (typeof KINDS)[number];
type Loaded = { state: State; rev: number; pos: Map<string, number> };

async function load(db: PoolClient, org: string, lock: boolean): Promise<Loaded> {
  const head = await db.query<{ settings: Settings; seq: number; rev: string }>(`select settings, seq, rev from property_manager.orgs where id = $1 ${lock ? "for update" : ""}`, [org]);
  if (!head.rows[0]) throw new WorkflowError("error.forbidden");
  const { rows } = await db.query<{ kind: Kind; id: string; pos: string; data: unknown }>("select kind, id, pos, data from property_manager.records where org_id = $1 order by pos", [org]);
  const lists = Object.fromEntries(KINDS.map((k) => [k, rows.filter((r) => r.kind === k).map((r) => r.data)])) as unknown as Pick<State, Kind>;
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
        [org, kind, json(rows)],
      );
    const kept = new Set(after[kind].map((x) => x.id));
    const gone = [...old.keys()].filter((id) => !kept.has(id));
    if (gone.length) await db.query("delete from property_manager.records where org_id = $1 and kind = $2 and id = any($3)", [org, kind, gone]);
  }
}

/** Pictures arrive inside a command. They go to the files table, so they are not read again with every request. */
async function storePictures(db: PoolClient, org: string, state: State): Promise<State> {
  const put = async (data: string) => {
    const bytes = Buffer.from(data.slice(data.indexOf(",") + 1), "base64");
    const mime = typeOf(bytes);
    // Not really a picture: harmless where it is, and refusing it here would block everything that comes after it.
    if (!mime?.startsWith("image/")) return data;
    const id = randomUUID();
    await db.query("insert into property_manager.files (org_id, id, mime, bytes) values ($1, $2, $3, $4)", [org, id, mime, bytes]);
    return FILE_URL + id;
  };
  const inline = (s?: string): s is string => Boolean(s?.startsWith("data:"));
  let { tickets, homes } = state;
  // Also moves the pictures that older versions kept in the records.
  for (const t of tickets.filter((x) => x.messages.some((m) => inline(m.photo)))) {
    const messages: Message[] = [];
    for (const m of t.messages) messages.push(inline(m.photo) ? { ...m, photo: await put(m.photo) } : m);
    tickets = tickets.map((x) => (x === t ? { ...t, messages } : x));
  }
  for (const h of homes.filter((x) => inline(x.planImage))) {
    const planImage = await put(h.planImage!);
    homes = homes.map((x) => (x === h ? { ...h, planImage } : x));
  }
  return tickets === state.tickets && homes === state.homes ? state : { ...state, tickets, homes };
}

export const readState = (org: string) => inOrg(org, (db) => load(db, org, false));

export const readRev = (org: string) =>
  inOrg(org, async (db) => Number((await db.query<{ rev: string }>("select rev from property_manager.orgs where id = $1", [org])).rows[0]?.rev ?? -1));

/** One command at a time per organisation: the row lock makes the second one wait and see the first one's result. */
export const changeState = (org: string, who: { role: string; id: string }, what: { command: string; target?: string }, change: (state: State) => State) =>
  inOrg(org, async (db) => {
    const { state, rev, pos } = await load(db, org, true);
    const changed = change(state);
    if (changed === state) return { state, rev };
    const next = await storePictures(db, org, changed);
    await save(db, org, state, next, pos);
    await db.query("update property_manager.orgs set settings = $2, seq = $3, rev = rev + 1 where id = $1", [org, json(next.settings), next.seq]);
    await db.query("insert into property_manager.audit (org_id, role, person_id, command, target) values ($1, $2, $3, $4, $5)", [org, who.role, who.id, what.command, what.target ?? null]);
    await queue(db, org, noticesFor(state, next));
    return { state: next, rev: rev + 1 };
  });
