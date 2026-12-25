"use client";

import { useRouter } from "next/navigation";
import { useApp } from "@/client/app";
import type { QuickReply, Said } from "@/core/types";
import { chatPath } from "@/lib/paths";

/** Starts a conversation with a first message and opens it. */
export function useStartChat() {
  const { send, say } = useApp();
  const router = useRouter();
  const start = async (said: Said, invoiceId?: string) => {
    const next = await send({ type: "ticket.start", ...said, invoiceId });
    // The new conversation is the first one, unless the same message opened a separate emergency.
    if (next?.tickets[0]) router.push(chatPath(next.tickets[0].id));
    return Boolean(next);
  };
  const startWith = (q: QuickReply) => start(typeof q === "string" ? { text: q } : { text: say(q), choice: q.k });
  return { start, startWith };
}
