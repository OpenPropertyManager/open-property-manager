"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, type ReactNode } from "react";

/** Details of one record. The id is in ?id=, so the pages also work on static hosting. */
function WithId({ children }: { children: (id: string) => ReactNode }) {
  return children(useSearchParams().get("id") ?? "");
}
export const RecordPage = ({ children }: { children: (id: string) => ReactNode }) => <Suspense><WithId>{children}</WithId></Suspense>;
