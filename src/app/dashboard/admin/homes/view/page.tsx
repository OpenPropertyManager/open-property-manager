"use client";

import { ArrowLeft, Pencil, Plus, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/client/app";
import { AppError } from "@/client/backends";
import { shrinkImage } from "@/client/image";
import { Empty, Field, PageHeader, StatusBadge } from "@/components/bits";
import { AssetList, FloorPlan } from "@/components/floor-plan";
import { RecordPage } from "@/components/record-page";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { addressOf } from "@/core/text";
import type { Home } from "@/core/types";
import { adminTicketPath, PATHS } from "@/lib/paths";

function AddressDialog({ home, onClose }: { home: Home; onClose: () => void }) {
  const { t, send, busy } = useApp();
  const fields = ["street", "number", "postalCode", "city"] as const;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const v = (k: string) => String(f.get(k) ?? ""); if (await send({ type: "home.save", home: { id: home.id, street: v("street"), number: v("number"), postalCode: v("postalCode"), city: v("city") } })) { toast.success(t("common.saved")); onClose(); } }}>
          <DialogHeader><DialogTitle>{t("homes.editAddress")}</DialogTitle><DialogDescription>{addressOf(home)}</DialogDescription></DialogHeader>
          {fields.map((k) => <Field key={k} id={k} label={t(`homes.${k}`)}><Input id={k} name={k} required maxLength={k === "street" ? 80 : k === "city" ? 60 : 12} defaultValue={home[k]} /></Field>)}
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>{t("common.cancel")}</Button><Button type="submit" disabled={busy}>{t("common.save")}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AssetDialog({ home, onClose }: { home: Home; onClose: () => void }) {
  const { t, say, send, busy } = useApp();
  const [roomId, setRoomId] = useState(home.rooms[0].id);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); if (await send({ type: "asset.save", homeId: home.id, asset: { name: String(f.get("name")), detail: String(f.get("detail")), roomId } })) onClose(); }}>
          <DialogHeader><DialogTitle>{t("plan.addAsset")}</DialogTitle><DialogDescription>{addressOf(home)}</DialogDescription></DialogHeader>
          <Field id="name" label={t("plan.assetName")}><Input id="name" name="name" required maxLength={60} /></Field>
          <Field id="detail" label={t("plan.assetDetail")}><Input id="detail" name="detail" maxLength={160} /></Field>
          <Field id="room" label={t("detail.room")}>
            <Select value={roomId} onValueChange={setRoomId}><SelectTrigger id="room" className="w-full"><SelectValue /></SelectTrigger><SelectContent>{home.rooms.map((r) => <SelectItem key={r.id} value={r.id}>{say(r.name)}</SelectItem>)}</SelectContent></Select>
          </Field>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>{t("common.cancel")}</Button><Button type="submit" disabled={busy}>{t("common.save")}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function HomeDetails({ homeId }: { homeId: string }) {
  const { t, say, state, send, busy, date } = useApp();
  const [dialog, setDialog] = useState<"address" | "asset">();
  const file = useRef<HTMLInputElement>(null);
  const home = state.homes.find((h) => h.id === homeId);
  if (!home) return <Empty>{t("error.notFound")}</Empty>;
  const people = state.residents.filter((r) => r.homeId === home.id && r.status !== "moved_out");
  const repairs = state.tickets.filter((x) => x.homeId === home.id && x.trade).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2"><Link href={PATHS.admin.homes}><ArrowLeft />{t("homes.back")}</Link></Button>
      <PageHeader title={addressOf(home)} subtitle={`${home.postalCode} ${home.city} · ${people.length ? people.map((p) => p.name).join(", ") : t("homes.vacant")}`}>
        <Button variant="outline" onClick={() => setDialog("address")}><Pencil />{t("homes.editAddress")}</Button>
      </PageHeader>
      <div className="grid items-start gap-6 @4xl/main:grid-cols-[3fr_2fr]">
        <Card>
          <CardHeader><CardTitle>{t("plan.title")}</CardTitle><CardDescription>{t("plan.uploadHelp")}</CardDescription></CardHeader>
          <CardContent className="space-y-4">
            <input
              ref={file} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" tabIndex={-1} data-testid="plan-file"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                try { if (await send({ type: "home.plan", homeId: home.id, image: await shrinkImage(f, 1600, 500_000) })) toast.success(t("common.saved")); } catch (err) { toast.error(t(err instanceof AppError ? err.key : "error.image")); }
              }}
            />
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" disabled={busy} onClick={() => file.current?.click()}><Upload />{t("plan.upload")}</Button>
              {home.planImage && <Button variant="outline" disabled={busy} onClick={() => send({ type: "home.plan", homeId: home.id, image: null })}><Trash2 />{t("plan.remove")}</Button>}
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element -- stored as a data URL */}
            {home.planImage && <img src={home.planImage} alt={t("plan.uploaded", { address: addressOf(home) })} className="w-full rounded-lg border bg-white" />}
            <FloorPlan home={home} />
          </CardContent>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle>{t("plan.assets")}</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <AssetList home={home} action={(id) => <Button size="icon" variant="ghost" className="size-8" disabled={busy} aria-label={`${t("common.remove")}: ${say(home.assets.find((a) => a.id === id)?.name)}`} onClick={() => send({ type: "asset.remove", homeId: home.id, assetId: id })}><Trash2 /></Button>} />
              <Button variant="outline" size="sm" onClick={() => setDialog("asset")}><Plus />{t("plan.addAsset")}</Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>{t("plan.history")}</CardTitle></CardHeader>
            <CardContent>
              {repairs.length === 0 ? <p className="text-sm text-muted-foreground">{t("plan.noHistory")}</p> : (
                <ul className="divide-y">{repairs.map((x) => <li key={x.id} className="flex items-center justify-between gap-3 py-2 text-sm"><span><Link href={adminTicketPath(x.id)} className="font-medium underline-offset-4 hover:underline">{say(x.title)}</Link><span className="block text-muted-foreground">{x.id} · {date(x.createdAt)}</span></span><StatusBadge ticket={x} /></li>)}</ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
      {dialog === "address" && <AddressDialog home={home} onClose={() => setDialog(undefined)} />}
      {dialog === "asset" && <AssetDialog home={home} onClose={() => setDialog(undefined)} />}
    </div>
  );
}

export default function HomePage() {
  return <RecordPage>{(id) => <HomeDetails homeId={id} />}</RecordPage>;
}
