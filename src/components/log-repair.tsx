"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useApp } from "@/client/app";
import { Choice, Field } from "@/components/bits";
import { FormDialog } from "@/components/form-dialog";
import { Textarea } from "@/components/ui/textarea";
import { addressOf } from "@/core/text";
import type { Trade, Urgency } from "@/core/types";
import { adminTicketPath } from "@/lib/paths";

export const TRADES: Trade[] = ["plumbing", "heating", "electrical", "locks", "general"];

/** For a renter who phones, or a repair in an empty home. */
export function LogRepairDialog({ homeId, roomId, description, onClose }: { homeId?: string; roomId?: string; description?: string; onClose: () => void }) {
  const { t, say, state, send } = useApp();
  const router = useRouter();
  const homes = [...state.homes].sort((a, b) => addressOf(a).localeCompare(addressOf(b), undefined, { numeric: true }));
  const [chosen, setChosen] = useState(homeId ?? homes[0]?.id ?? "");
  const home = homes.find((h) => h.id === chosen);
  const renter = state.residents.find((r) => r.homeId === chosen && r.status === "active");
  return (
    <FormDialog
      title={t("log.title")} text={renter ? t("log.renter", { name: renter.name }) : t("log.nobody")} onClose={onClose} disabled={!home}
      onSave={async (v) => {
        const next = await send({ type: "ticket.log", homeId: chosen, roomId: v("roomId"), trade: v("trade") as Trade, urgency: v("urgency") as Urgency, description: v("description") });
        if (next) router.push(adminTicketPath(next.tickets[0].id));
        return next;
      }}
    >
      {!homeId && <Field id="home" label={t("col.home")}><Choice id="home" value={chosen} onChange={setChosen} options={homes.map((h) => [h.id, addressOf(h)])} /></Field>}
      <Field id="description" label={t("log.what")}><Textarea id="description" name="description" required rows={3} maxLength={1000} defaultValue={description} /></Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field id="roomId" label={t("detail.room")}><Choice key={chosen} id="roomId" initial={roomId} options={(home?.rooms ?? []).map((r) => [r.id, say(r.name)])} /></Field>
        <Field id="trade" label={t("detail.issue")}><Choice id="trade" options={TRADES.map((x) => [x, t(`trade.${x}`)])} /></Field>
        <Field id="urgency" label={t("col.urgency")}><Choice id="urgency" initial="routine" options={(["emergency", "urgent", "routine"] as const).map((x) => [x, t(`urgency.${x}`)])} /></Field>
      </div>
    </FormDialog>
  );
}
