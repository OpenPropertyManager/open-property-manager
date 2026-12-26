"use client";

import { useApp } from "@/client/app";
import { useStartChat } from "@/client/use-start-chat";
import { PageHeader } from "@/components/bits";
import { AssetList, FloorPlan } from "@/components/floor-plan";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { addressOf } from "@/core/text";
import { pictureUrl } from "@/lib/paths";

export default function MyHomePage() {
  const { t, say, state, busy, lang } = useApp();
  const { start } = useStartChat();
  const home = state.homes[0];
  if (!home) return null;
  return (
    <div className="space-y-6">
      <PageHeader title={`${addressOf(home)}, ${home.city}`} subtitle={t("myhome.subtitle")} />
      <div className="grid items-start gap-6 @4xl/main:grid-cols-[2fr_1fr]">
        <Card>
          <CardHeader><CardTitle>{t("myhome.report")}</CardTitle><CardDescription>{t("myhome.reportHelp")}</CardDescription></CardHeader>
          <CardContent className="space-y-4">
            <FloorPlan home={home} onPick={(id) => { if (!busy) void start({ text: t("myhome.roomProblem", { room: say(home.rooms.find((r) => r.id === id)?.name) }) }); }} />
            {/* eslint-disable-next-line @next/next/no-img-element -- stored as a data URL */}
            {home.planImage && <img src={pictureUrl(home.planImage, lang)} alt={t("plan.uploaded", { address: addressOf(home) })} className="w-full rounded-lg border bg-white" />}
          </CardContent>
        </Card>
        <Card><CardHeader><CardTitle>{t("plan.assets")}</CardTitle></CardHeader><CardContent><AssetList home={home} /></CardContent></Card>
      </div>
    </div>
  );
}
