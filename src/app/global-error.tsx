"use client";

import { GeistSans } from "geist/font/sans";
import { useEffect, useState } from "react";
import { demoStorage } from "@/client/backends";
import { Problem } from "@/components/problem";
import type { Lang } from "@/core/types";
import "./globals.css";

/** The whole app fails, for example on saved demo data that is damaged. */
export default function AppProblem({ error }: { error: Error }) {
  const [lang, setLang] = useState<Lang>("en");
  const [demo, setDemo] = useState(false);
  useEffect(() => {
    console.error(error);
    setDemo(demoStorage.saved());
    try {
      if (localStorage.getItem("property-manager-lang") === "nl") setLang("nl");
    } catch {
      // Blocked storage: English.
    }
  }, [error]);
  const reload = () => window.location.reload();
  return (
    <html lang={lang}>
      <body className={`${GeistSans.variable} font-sans antialiased`}>
        <Problem lang={lang} retry={reload} startOver={demo ? () => { demoStorage.reset(); reload(); } : undefined} />
      </body>
    </html>
  );
}
