import { after } from "next/server";
import { isLive } from "@/server/db/pool";
import { answer, fail, readBytes } from "@/server/http";
import { deliver } from "@/server/mail";
import { settlePayment } from "@/server/payments";

export const maxDuration = 30;

/** Called by the payment provider. An error answer makes it try again later, for about a day. */
export async function POST(req: Request) {
  if (!isLive()) return fail("error.notFound", 404);
  return answer(async () => {
    const id = new URLSearchParams((await readBytes(req, 1000))?.toString("utf8") ?? "").get("id") ?? "";
    await settlePayment(id);
    after(deliver);
    return { ok: true };
  });
}
