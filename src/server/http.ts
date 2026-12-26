import type { Key } from "@/i18n/catalog";
import { WorkflowError } from "@/core/workflow";

export const fail = (error: Key, status: number) => Response.json({ error }, { status, headers: { "cache-control": "no-store" } });
export const ok = (body: unknown) => Response.json(body, { headers: { "cache-control": "no-store" } });

/** Only pages of this site may post here. Browsers always send at least one of these headers. */
export function sameOrigin(req: Request): boolean {
  const site = req.headers.get("sec-fetch-site");
  if (site) return site === "same-origin";
  const origin = req.headers.get("origin");
  if (!origin) return true; // not a browser, so no cookies to abuse
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  return URL.canParse(origin) && new URL(origin).host === host;
}

/** Reads a body up to `max` bytes, without trusting Content-Length. */
export async function readBytes(req: Request, max: number): Promise<Buffer | null> {
  const reader = req.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export async function readJson(req: Request, max: number): Promise<unknown> {
  try {
    return JSON.parse((await readBytes(req, max))?.toString("utf8") ?? "null");
  } catch {
    return null;
  }
}

/** The address the hosting platform reports. A visitor can fake it on a bare server, so the daily limit counts for everyone. */
export const visitorOf = (req: Request) => req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";

/** Known refusals become a message for the person; anything else is logged without personal data. */
export async function answer(work: () => Promise<unknown>): Promise<Response> {
  try {
    return ok(await work());
  } catch (e) {
    if (e instanceof WorkflowError) return fail(e.key, e.key === "error.forbidden" ? 403 : 400);
    const { name, code } = e as { name?: string; code?: string };
    console.error(`request failed: ${name ?? "error"} ${code ?? ""}`);
    return fail("error.unknown", 500);
  }
}
