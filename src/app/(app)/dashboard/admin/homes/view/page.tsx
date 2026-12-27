"use client";

import { ArrowLeft, LayoutGrid, Pencil, Plus, Trash2, Upload, Wrench } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { newId } from "@/lib/utils";
import { useApp } from "@/client/app";
import { AppError } from "@/client/backends";
import { shrinkImage } from "@/client/image";
import { AddressDialog } from "@/components/address-dialog";
import { Choice, Empty, Field, PageHeader, StatusBadge } from "@/components/bits";
import { AssetList, FloorPlan } from "@/components/floor-plan";
import { ConfirmDialog, FormDialog } from "@/components/form-dialog";
import { LogRepairDialog } from "@/components/log-repair";
import { RecordPage } from "@/components/record-page";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { leaseStatus, rentAt, rentersOf } from "@/core/rent";
import { addressOf } from "@/core/text";
import type { Asset, Home } from "@/core/types";
import { adminResidentPath, adminTicketPath, PATHS, pictureUrl } from "@/lib/paths";

function AssetDialog({ home, asset, onClose }: { home: Home; asset?: Asset; onClose: () => void }) {
  const { t, say, send } = useApp();
  return (
    <FormDialog title={t(asset ? "plan.editAsset" : "plan.addAsset")} onClose={onClose} onSave={(v) => send({ type: "asset.save", homeId: home.id, asset: { id: asset?.id, name: v("name"), detail: v("detail"), roomId: v("roomId") } })}>
      <Field id="name" label={t("plan.assetName")}><Input id="name" name="name" required maxLength={60} defaultValue={say(asset?.name)} /></Field>
      <Field id="detail" label={t("plan.assetDetail")}><Input id="detail" name="detail" maxLength={160} defaultValue={say(asset?.detail)} /></Field>
      <Field id="roomId" label={t("detail.room")}><Choice id="roomId" initial={asset?.roomId} options={home.rooms.map((r) => [r.id, say(r.name)])} /></Field>
    </FormDialog>
  );
}

/** Which rooms there are. The drawing is made from the list. */
function RoomsDialog({ home, onClose }: { home: Home; onClose: () => void }) {
  const { t, say, send } = useApp();
  const [rooms, setRooms] = useState(home.rooms.map((r) => ({ key: r.id, id: r.id as string | undefined, name: say(r.name) })));
  return (
    <FormDialog
      title={t("rooms.title")} text={t("rooms.text")} onClose={onClose} disabled={!rooms.length}
      // A name that was not changed is left empty, so it stays translated.
      onSave={() => send({ type: "home.rooms", homeId: home.id, rooms: rooms.map((r) => ({ id: r.id, name: r.id && r.name === say(home.rooms.find((x) => x.id === r.id)?.name) ? "" : r.name })) })}
    >
      <ul className="space-y-2">
        {rooms.map((r, i) => (
          <li key={r.key} className="flex gap-2">
            <Input aria-label={t("rooms.name", { n: i + 1 })} required maxLength={40} value={r.name} onChange={(e) => setRooms(rooms.map((x) => (x === r ? { ...r, name: e.target.value } : x)))} />
            <Button type="button" size="icon" variant="ghost" aria-label={`${t("common.remove")}: ${r.name}`} onClick={() => setRooms(rooms.filter((x) => x !== r))}><Trash2 /></Button>
          </li>
        ))}
      </ul>
      {rooms.length < 12 && <Button type="button" size="sm" variant="outline" onClick={() => setRooms([...rooms, { key: newId(), id: undefined, name: "" }])}><Plus />{t("rooms.add")}</Button>}
    </FormDialog>
  );
}

function HomeDetails({ homeId }: { homeId: string }) {
  const { t, say, state, send, busy, date, money, today, lang } = useApp();
  const [dialog, setDialog] = useState<"address" | "asset" | "rooms" | "repair" | "remove">();
  const [asset, setAsset] = useState<Asset>();
  const router = useRouter();
  const file = useRef<HTMLInputElement>(null);
  const home = state.homes.find((h) => h.id === homeId);
  if (!home) return <Empty>{t("error.notFound")}</Empty>;
  const people = state.residents.filter((r) => r.homeId === home.id && r.status !== "moved_out");
  const repairs = state.tickets.filter((x) => x.homeId === home.id && x.trade).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const lease = state.leases.find((l) => l.homeId === home.id && leaseStatus(l, today) === "active") ?? state.leases.find((l) => l.homeId === home.id && leaseStatus(l, today) === "upcoming");
  const used = [state.residents, state.leases, state.tickets, state.tasks].some((list: { homeId?: string }[]) => list.some((x) => x.homeId === home.id));

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2 lg:hidden"><Link href={PATHS.admin.homes}><ArrowLeft />{t("homes.back")}</Link></Button>
      <PageHeader title={addressOf(home)} subtitle={`${home.postalCode} ${home.city} · ${people.length ? people.map((p) => p.name).join(", ") : t("homes.vacant")}`}>
        <Button onClick={() => setDialog("repair")}><Wrench />{t("log.title")}</Button><Button variant="outline" onClick={() => setDialog("address")}><Pencil />{t("homes.editAddress")}</Button>{!used && <Button variant="outline" onClick={() => setDialog("remove")}><Trash2 />{t("common.remove")}</Button>}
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
              <Button variant="outline" onClick={() => setDialog("rooms")}><LayoutGrid />{t("rooms.title")}</Button>
              <Button variant="outline" disabled={busy} onClick={() => file.current?.click()}><Upload />{t("plan.upload")}</Button>
              {home.planImage && <Button variant="outline" disabled={busy} onClick={() => send({ type: "home.plan", homeId: home.id, image: null })}><Trash2 />{t("plan.remove")}</Button>}
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element -- stored as a data URL */}
            {home.planImage && <img src={pictureUrl(home.planImage, lang)} alt={t("plan.uploaded", { address: addressOf(home) })} className="w-full rounded-lg border bg-white" />}
            <FloorPlan home={home} />
          </CardContent>
        </Card>
        <div className="space-y-6">
          <Card className="gap-3">
            <CardHeader><CardTitle>{t("home.who")}</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              {people.length === 0 ? <p className="text-muted-foreground">{t("homes.vacant")}</p> : <ul>{people.map((p) => <li key={p.id}><Link href={adminResidentPath(p.id)} className="tap font-medium underline-offset-4 hover:underline">{p.name}</Link></li>)}</ul>}
              {lease && <p className="text-muted-foreground">{!rentersOf(lease).some((id) => people.some((p) => p.id === id)) && `${rentersOf(lease).map((id) => state.residents.find((r) => r.id === id)?.name).join(", ")} · `}{t("lease.perMonth")}: {money(rentAt(lease, today) + lease.serviceCents)} · {date(lease.start)} – {lease.end ? date(lease.end) : t("lease.open")}</p>}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>{t("plan.assets")}</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <AssetList home={home} action={(id) => <span className="flex"><Button size="icon" variant="ghost" className="size-8" aria-label={`${t("common.edit")}: ${say(home.assets.find((a) => a.id === id)?.name)}`} onClick={() => { setAsset(home.assets.find((a) => a.id === id)); setDialog("asset"); }}><Pencil /></Button><Button size="icon" variant="ghost" className="size-8" disabled={busy} aria-label={`${t("common.remove")}: ${say(home.assets.find((a) => a.id === id)?.name)}`} onClick={() => send({ type: "asset.remove", homeId: home.id, assetId: id })}><Trash2 /></Button></span>} />
              <Button variant="outline" size="sm" onClick={() => { setAsset(undefined); setDialog("asset"); }}><Plus />{t("plan.addAsset")}</Button>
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
      {dialog === "rooms" && <RoomsDialog home={home} onClose={() => setDialog(undefined)} />}
      {dialog === "repair" && <LogRepairDialog homeId={home.id} onClose={() => setDialog(undefined)} />}
      {dialog === "remove" && <ConfirmDialog title={t("homes.removeTitle", { address: addressOf(home) })} text={t("homes.removeText")} confirm={t("common.remove")} onClose={() => setDialog(undefined)} onConfirm={async () => { if (await send({ type: "home.remove", homeId: home.id })) router.push(PATHS.admin.homes); }} />}
      {dialog === "asset" && <AssetDialog home={home} asset={asset} onClose={() => setDialog(undefined)} />}
    </div>
  );
}

export default function HomePage() {
  return <RecordPage>{(id) => <HomeDetails homeId={id} />}</RecordPage>;
}
