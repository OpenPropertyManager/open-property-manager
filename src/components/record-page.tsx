"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, type ReactNode } from "react";

/** Details of one record. The id is in ?id=, so the pages also work on static hosting. */
function WithId({ name = "id", children }: { name?: string; children: (id: string) => ReactNode }) {
  return children(useSearchParams().get(name) ?? "");
}
export const RecordPage = ({ name, children }: { name?: string; children: (id: string) => ReactNode }) => <Suspense><WithId name={name}>{children}</WithId></Suspense>;
