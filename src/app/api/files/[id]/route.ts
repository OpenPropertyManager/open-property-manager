import { WorkflowError } from "@/core/workflow";
import { memberOf } from "@/server/auth";
import { isLive } from "@/server/db/pool";
import { readFile } from "@/server/files";
import { answer, fail } from "@/server/http";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!isLive()) return fail("error.notFound", 404);
  const { id } = await params;
  let file: Awaited<ReturnType<typeof readFile>> | undefined;
  const problem = await answer(async () => {
    const member = await memberOf(req);
    if (!member) throw new WorkflowError("error.forbidden");
    file = await readFile(member, id);
    return null; // not used: the file itself is the answer
  });
  if (!file) return problem;
  // The page fetches it and shows it itself. Opened directly, it downloads and never runs as a page of this site.
  return new Response(new Uint8Array(file.bytes), {
    headers: { "content-type": file.mime, "content-disposition": "attachment", "cache-control": "private, max-age=3600", "x-content-type-options": "nosniff" },
  });
}
