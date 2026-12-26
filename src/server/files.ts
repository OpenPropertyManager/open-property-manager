import { randomUUID } from "node:crypto";
import { fileIds, viewFor } from "@/core/access";
import { MAX_FILE } from "@/core/papers";
import type { FileRef } from "@/core/types";
import { WorkflowError } from "@/core/workflow";
import type { Member } from "./auth";
import { inOrg } from "./db/pool";
import { readState } from "./db/store";

/** Looks at the first bytes, because the name and type a browser sends can be anything. */
export function typeOf(b: Buffer): string | null {
  if (b.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  return null;
}

/** Stores a file. It means something only once a document or inspection refers to it. */
export async function storeFile({ org, actor }: Member, bytes: Buffer | null): Promise<FileRef> {
  if (actor.role !== "manager") throw new WorkflowError("error.forbidden");
  const mime = bytes && bytes.length <= MAX_FILE ? typeOf(bytes) : null;
  if (!bytes || !mime) throw new WorkflowError("error.file");
  const id = randomUUID();
  await inOrg(org, async (db) => {
    await db.query("insert into property_manager.files (org_id, id, mime, bytes) values ($1, $2, $3, $4)", [org, id, mime, bytes]);
    // Clears what nothing refers to: removed documents and uploads that were never saved. A day later, so nobody loses work.
    await db.query(
      `delete from property_manager.files f where f.org_id = $1 and f.created_at < now() - interval '1 day' and not exists (
         select 1 from property_manager.records r where r.org_id = $1 and r.kind in ('documents', 'inspections') and strpos(r.data::text, f.id) > 0)`, [org]);
  });
  return { id, mime, size: bytes.length };
}

/** Only for someone who can see the document or inspection it belongs to. */
export async function readFile({ org, actor }: Member, id: string): Promise<{ mime: string; bytes: Buffer }> {
  if (!fileIds(viewFor((await readState(org)).state, actor)).has(id)) throw new WorkflowError("error.notFound");
  const { rows } = await inOrg(org, (db) => db.query<{ mime: string; bytes: Buffer }>("select mime, bytes from property_manager.files where org_id = $1 and id = $2", [org, id]));
  if (!rows[0]) throw new WorkflowError("error.notFound");
  return rows[0];
}
