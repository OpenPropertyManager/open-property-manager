"use client";

import { Building2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useApp } from "@/client/app";
import { AppError, call } from "@/client/backends";
import { Field } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { Role } from "@/core/types";
import type { Key } from "@/i18n/catalog";

type Preview = { org: string; role: Role; email: string | null };
const post = <T,>(url: string, body: unknown) => call<T>(url, { method: "POST", body: JSON.stringify(body) });

export default function InvitePage() {
  const { t } = useApp();
  const [token, setToken] = useState("");
  const [invite, setInvite] = useState<Preview>();
  const [error, setError] = useState<Key>();
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const found = window.location.hash.slice(1);
    // Out of the address bar and history straight away.
    window.history.replaceState(null, "", window.location.pathname);
    if (found) setToken(found);
    else setToken((had) => { if (!had) setError("auth.badInvite"); return had; });
  }, []);
  useEffect(() => {
    if (!token) return;
    setError(undefined);
    post<Preview>("/api/invitations/accept", { token }).then(setInvite).catch(() => setError("auth.badInvite"));
  }, [token]);

  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <Building2 className="mb-2 size-8 text-primary" />
          <CardTitle className="text-2xl"><h1>{t("auth.contractorTitle")}</h1></CardTitle>
          {invite && <CardDescription>{t("auth.invitedBy", { org: invite.org })}</CardDescription>}
        </CardHeader>
        <CardContent className="space-y-4">
          {!invite ? <p role={error ? "alert" : "status"}>{t(error ?? "common.loading")}</p> : (
            <form
              className="space-y-4"
              onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                const password = f.get("password");
                setPending(true);
                setError(undefined);
                try {
                  const { email } = await post<{ email: string }>("/api/invitations/accept", { token, password, email: f.get("email") });
                  // The account is there now. If this fails, they can sign in on the first page.
                  await post("/api/auth/sign-in/email", { email, password }).catch(() => {});
                  window.location.assign("/");
                } catch (x) {
                  setError(x instanceof AppError ? x.key : "error.unknown");
                  setPending(false);
                }
              }}
            >
              <Field id="email" label={t("common.email")}><Input id="email" name="email" type="email" autoComplete="email" required readOnly={Boolean(invite.email)} defaultValue={invite.email ?? ""} /></Field>
              <Field id="password" label={t("auth.password")} help={t("auth.passwordHelp")}><Input id="password" name="password" type="password" autoComplete="new-password" required minLength={10} maxLength={128} /></Field>
              {error && <p role="alert" className="text-sm text-destructive">{t(error)}</p>}
              <Button type="submit" className="w-full" disabled={pending}>{t("auth.create")}</Button>
            </form>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
