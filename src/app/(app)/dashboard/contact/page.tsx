"use client";

import { Mail, MapPin, Phone, Siren } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/client/app";
import { Field, Tag } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { chatPath } from "@/lib/paths";

export default function ContactPage() {
  const { t, say, state, send, busy, ago } = useApp();
  const router = useRouter();
  const [message, setMessage] = useState("");
  const s = state.settings;
  const tiles = [{ icon: Mail, label: t("common.email"), value: s.email }, { icon: Phone, label: t("common.phone"), value: s.phone }, ...(s.emergencyPhone ? [{ icon: Siren, label: t("set.emergencyPhone"), value: s.emergencyPhone }] : []), { icon: MapPin, label: t("common.address"), value: s.address }];
  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 py-4">
      <div className="space-y-3 text-center">
        <h1 className="text-4xl font-extrabold tracking-tight">{t("contact.title")}</h1>
        <p className="mx-auto max-w-2xl text-lg text-muted-foreground">{t("contact.subtitle")}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-[repeat(auto-fit,minmax(12rem,1fr))]">
        {tiles.map(({ icon: Icon, label, value }) => <Card key={label} className="items-center gap-2 px-3 text-center"><Icon className="text-primary" /><p className="text-sm text-muted-foreground">{label}</p><p className="font-medium break-words">{value}</p></Card>)}
      </div>
      <Card>
        <CardContent>
          <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); const next = await send({ type: "request.send", message });
            if (!next) return;
            setMessage("");
            // A message about a danger became an emergency: show what to do now.
            if (next.tickets.length > state.tickets.length) router.push(chatPath(next.tickets[0].id));
            else toast.success(t("contact.sent")); }}>
            <Field id="message" label={t("contact.message")}><Textarea id="message" required rows={5} maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} /></Field>
            <Button type="submit" disabled={busy || !message.trim()}>{t("contact.send")}</Button>
          </form>
        </CardContent>
      </Card>
      {state.requests.length > 0 && (
        <Card>
          <CardHeader><CardTitle>{t("contact.mine")}</CardTitle></CardHeader>
          <CardContent><ul className="divide-y">{state.requests.map((r) => <li key={r.id} className="flex items-start justify-between gap-4 py-3"><span>{say(r.message)}<span className="block text-sm text-muted-foreground">{ago(r.at)}</span>{r.answer && <span className="mt-2 block rounded-lg bg-accent p-3 whitespace-pre-wrap text-accent-foreground"><span className="font-medium">{s.orgName}:</span> {r.answer}</span>}</span><Tag tone={r.resolved ? "green" : "blue"}>{t(r.resolved ? "contact.resolved" : "contact.waiting")}</Tag></li>)}</ul></CardContent>
        </Card>
      )}
    </div>
  );
}
