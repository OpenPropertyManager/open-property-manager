"use client";

import { useApp } from "@/client/app";
import { PageHeader } from "@/components/bits";
import { LookOptions, LookReset } from "@/components/look-options";

export default function AppearancePage() {
  const { t } = useApp();
  return (
    <div className="space-y-6">
      <PageHeader title={t("look.title")} subtitle={t("look.subtitle")}><LookReset /></PageHeader>
      <LookOptions wide />
    </div>
  );
}
