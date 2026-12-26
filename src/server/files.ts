import { randomUUID } from "node:crypto";
import { FILE_URL, fileIds, viewFor } from "@/core/access";
import { MAX_FILE } from "@/core/papers";
import type { Actor, FileRef } from "@/core/types";
import { WorkflowError } from "@/core/workflow";
import type { Member } from "./auth";
import { inOrg } from "./db/pool";
import { typeOf } from "./file-type";
import { readState } from "./db/store";
import { mayAct } from "./limits";

/** Renters and contractors add files to a repair. Owners only look. */
export const mayStore = (actor: Actor) => actor.role !== "owner";

/** Stores a file. It means something only once something refers to it. */
export async function storeFile({ org, actor }: Member, bytes: Buffer | null): Promise<FileRef> {
  if (!mayStore(actor)) throw new WorkflowError("error.forbidden");
  if (actor.role !== "manager" && !mayAct(`${org}/${actor.role}/${actor.id}`, true)) throw new WorkflowError("error.dayLimit");
  const mime = bytes && bytes.length <= MAX_FILE ? typeOf(bytes) : null;
  if (!bytes || !mime) throw new WorkflowError("error.file");
  const id = randomUUID();
  await inOrg(org, (db) => db.query("insert into property_manager.files (org_id, id, mime, bytes) values ($1, $2, $3, $4)", [org, id, mime, bytes]));
  const today = new Date().toISOString().slice(0, 10);
  if (cleaned.get(org) !== today) {
    cleaned.set(org, today);
    await cleanFiles(org);
  }
  return { id, mime, size: bytes.length };
}

const cleaned = new Map<string, string>();
/** Clears what nothing refers to: removed documents and uploads that were never saved. A day later, so nobody loses work. */
export const cleanFiles = (org: string) =>
  inOrg(org, (db) => db.query(
    `with used as (
       select data->'file'->>'id' as id from property_manager.records where org_id = $1 and kind in ('documents', 'bills')
       union all select p #>> '{}' from property_manager.records, jsonb_path_query(data, '$.files[*].file.id') p where org_id = $1 and kind = 'tickets'
       union all select p #>> '{}' from property_manager.records, jsonb_path_query(data, '$.items[*].photos[*].id') p where org_id = $1 and kind = 'inspections'
       union all select substr(p #>> '{}', $2) from property_manager.records, jsonb_path_query(data, '$.messages[*].photo') p where org_id = $1 and kind = 'tickets'
       union all select substr(data->>'planImage', $2) from property_manager.records where org_id = $1 and kind = 'homes')
     delete from property_manager.files f where f.org_id = $1 and f.created_at < now() - interval '1 day' and not exists (select 1 from used where used.id = f.id)`, [org, FILE_URL.length + 1]));

/** Only for someone who can see what it belongs to. */
export async function readFile({ org, actor }: Member, id: string): Promise<{ mime: string; bytes: Buffer }> {
  if (!fileIds(viewFor((await readState(org)).state, actor)).has(id)) throw new WorkflowError("error.notFound");
  const { rows } = await inOrg(org, (db) => db.query<{ mime: string; bytes: Buffer }>("select mime, bytes from property_manager.files where org_id = $1 and id = $2", [org, id]));
  if (!rows[0]) throw new WorkflowError("error.notFound");
  return rows[0];
}
