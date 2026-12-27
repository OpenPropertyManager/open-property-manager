"use client";

import { useEffect } from "react";
import { useApp } from "@/client/app";
import { Problem } from "@/components/problem";

/** One page fails: the menu stays, so people can go on with something else. */
export default function PageProblem({ error, reset }: { error: Error; reset: () => void }) {
  const { lang, session, reset: startOver } = useApp();
  useEffect(() => console.error(error), [error]);
  return <Problem lang={lang} retry={reset} startOver={session?.mode === "demo" ? () => { startOver(); reset(); } : undefined} />;
}
