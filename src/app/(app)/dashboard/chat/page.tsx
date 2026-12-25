"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Chat } from "@/components/chat";

function ChatFromUrl() {
  const id = useSearchParams().get("ticket") ?? undefined;
  return <Chat key={id ?? "new"} ticketId={id} />;
}

export default function ChatPage() {
  return <Suspense><ChatFromUrl /></Suspense>;
}
