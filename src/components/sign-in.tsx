"use client";

import { useState } from "react";
import { useApp } from "@/client/app";
import { AppError, call } from "@/client/backends";
import { Field } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export function SignIn() {
  const { t, refresh } = useApp();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-2xl"><h1>{t("auth.welcome")}</h1></CardTitle>
        <CardDescription>{t("auth.text")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            setPending(true);
            setError("");
            try {
              await call("/api/auth/sign-in/email", { method: "POST", body: JSON.stringify({ email: form.get("email"), password: form.get("password") }) });
              await refresh();
            } catch (x) {
              setError(t(x instanceof AppError && (x.key === "auth.tooOften" || x.key === "error.busy") ? x.key : "auth.wrong"));
            } finally {
              setPending(false);
            }
          }}
        >
          <Field id="email" label={t("common.email")}><Input id="email" name="email" type="email" autoComplete="email" required /></Field>
          <Field id="password" label={t("auth.password")}><Input id="password" name="password" type="password" autoComplete="current-password" required /></Field>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" className="w-full" disabled={pending}>{t("auth.signIn")}</Button>
          <p className="text-center text-sm text-muted-foreground">{t("auth.inviteOnly")}</p>
        </form>
      </CardContent>
    </Card>
  );
}
