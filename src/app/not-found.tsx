"use client";

import Link from "next/link";
import { useApp } from "@/client/app";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  const { t } = useApp();
  return <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-4 text-center"><h1 className="text-2xl font-bold">{t("notfound.title")}</h1><Button asChild><Link href="/dashboard">{t("notfound.go")}</Link></Button></main>;
}
