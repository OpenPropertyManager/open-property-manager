"use client";

import { Users } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/client/app";
import { AppError, call } from "@/client/backends";
import { Field } from "@/components/bits";
import { ConfirmDialog } from "@/components/form-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { Colleague } from "@/server/team";

/** Who else can manage. Someone you invite gets the same rights as you. */
export function Team() {
  const { t } = useApp();
  const [team, setTeam] = useState<Colleague[]>([]);
  const [removing, setRemoving] = useState<Colleague>();
  const load = useCallback(() => call<Colleague[]>("/api/team").then(setTeam).catch(() => toast.error(t("error.unknown"))), []); // eslint-disable-line react-hooks/exhaustive-deps -- once, not on every new `t`
  useEffect(() => void load(), [load]);
  const [email, setEmail] = useState("");
  const [waiting, setWaiting] = useState(false);
  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2"><Users className="h-5 w-5" />{t("team.title")}</CardTitle></CardHeader>
      <CardContent className="space-y-6">
        <ul className="divide-y rounded-lg border">
          {team.map((c) => (
            <li key={c.id} className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
              <span className="min-w-0 flex-1 break-words">{c.email}{(c.you || c.waiting) && <span className="text-sm text-muted-foreground"> · {t(c.you ? "team.you" : "team.waiting")}</span>}</span>
              {!c.you && <Button size="sm" variant="outline" aria-label={`${t("team.remove")}: ${c.email}`} onClick={() => setRemoving(c)}>{t("team.remove")}</Button>}
            </li>
          ))}
        </ul>
        {removing && <ConfirmDialog title={t("team.remove")} text={t("team.removeText", { email: removing.email })} onClose={() => setRemoving(undefined)} onConfirm={async () => {
          try {
            await call("/api/team", { method: "DELETE", body: JSON.stringify({ id: removing.id }) });
            toast.success(t("team.removed"));
          } catch (err) {
            toast.error(t(err instanceof AppError ? err.key : "error.unknown"));
          }
          await load();
        }} />}
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setWaiting(true);
            try {
              const { url, mailed } = await call<{ url: string; mailed: boolean }>("/api/invitations", { method: "POST", body: JSON.stringify({ role: "manager", email }) });
              await navigator.clipboard.writeText(url);
              toast.success(mailed ? t("res.mailed", { email }) : t("res.copied"));
              setEmail("");
              await load();
            } catch (err) {
              toast.error(t(err instanceof AppError ? err.key : "error.unknown"));
            }
            setWaiting(false);
          }}
        >
          <Field id="colleague" label={t("set.colleague")} help={t("set.colleagueText")}><Input id="colleague" type="email" required maxLength={160} value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Button type="submit" disabled={waiting}>{t("res.invite")}</Button>
        </form>
      </CardContent>
    </Card>
  );
}
