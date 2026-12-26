"use client";

import { ArrowLeft, Camera, CircleCheck, Loader2, Pencil, Printer, Trash2, TriangleAlert, Wrench, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/client/app";
import { AppError } from "@/client/backends";
import { useFiles } from "@/client/files";
import { Empty, Field, Tag } from "@/components/bits";
import { ConfirmDialog } from "@/components/form-dialog";
import { LogRepairDialog } from "@/components/log-repair";
import { CONDITION_TONE, SignCard, Signatures, StoredImage } from "@/components/papers";
import { RecordPage } from "@/components/record-page";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { before, WORSE } from "@/core/papers";
import { addressOf } from "@/core/text";
import type { Condition, FileRef, Inspection, InspectionItem, Meter } from "@/core/types";
import { PATHS } from "@/lib/paths";
import { cn } from "@/lib/utils";

const CONDITIONS: Condition[] = ["good", "fair", "bad"];
const METERS: Meter[] = ["electricity", "gas", "water"];
const PICKED: Record<Condition, string> = { good: "border-green-700 bg-green-700 text-white", fair: "border-yellow-400 bg-yellow-400 text-yellow-950", bad: "border-red-700 bg-red-700 text-white" };

/** One room, made for a thumb: every tap is saved right away. */
function RoomForm({ inspection, item, was }: { inspection: Inspection; item: InspectionItem; was?: InspectionItem }) {
  const { t, say, send } = useApp();
  const files = useFiles();
  const picker = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState(say(item.note));
  const [adding, setAdding] = useState(false);
  // A photo takes a moment. What was tapped in the meantime must not be undone by it.
  const latest = useRef({ item, note });
  useEffect(() => { latest.current = { item, note }; });
  const room = say(item.name);
  const save = (patch: { condition?: Condition; photos?: FileRef[] }) => {
    const now = latest.current;
    return send({ type: "inspection.item", inspectionId: inspection.id, itemId: item.id, condition: now.item.condition, note: now.note, photos: now.item.photos, ...patch });
  };
  return (
    <Card className="gap-3 py-4">
      <CardHeader className="px-4"><CardTitle><h2>{room}</h2></CardTitle>{was?.condition && <p className="text-sm text-muted-foreground">{t("insp.wasIn", { condition: t(`cond.${was.condition}`) })}{say(was.note) && `: ${say(was.note)}`}</p>}</CardHeader>
      <CardContent className="space-y-3 px-4">
        <fieldset>
          <legend className="sr-only">{t("insp.condition", { room })}</legend>
          <div className="grid grid-cols-3 gap-2">
            {CONDITIONS.map((c) => (
              <label key={c} className={cn("flex min-h-12 cursor-pointer items-center justify-center rounded-lg border px-2 text-center text-sm font-medium has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-offset-2", item.condition === c ? PICKED[c] : "bg-background hover:border-primary")}>
                <input type="radio" className="sr-only" name={`${inspection.id}-${item.id}`} checked={item.condition === c} onChange={() => void save({ condition: c })} />{t(`cond.${c}`)}
              </label>
            ))}
          </div>
        </fieldset>
        <Textarea rows={2} maxLength={1000} aria-label={`${t("insp.note")} ${room}`} placeholder={t("insp.note")} value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => { if (note !== say(item.note)) void save({}); }} />
        {item.photos.length > 0 && (
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {item.photos.map((p, n) => (
              <li key={p.id} className="relative"><StoredImage file={p} alt={t("insp.photo", { n: n + 1, room })} className="aspect-square w-full rounded-lg border object-cover" />
                <button type="button" aria-label={`${t("insp.removePhoto", { n: n + 1 })}: ${room}`} className="absolute top-0 right-0 flex size-11 items-start justify-end p-1" onClick={() => void save({ photos: latest.current.item.photos.filter((x) => x.id !== p.id) })}><span className="flex size-7 items-center justify-center rounded-full bg-black/70 text-white"><X className="size-4" /></span></button></li>
            ))}
          </ul>
        )}
        <input
          ref={picker} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" tabIndex={-1} data-testid={`photo-${item.id}`}
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            setAdding(true);
            try {
              const photo = await files.savePhoto(f);
              await save({ photos: [...latest.current.item.photos, photo] });
            } catch (err) { toast.error(t(err instanceof AppError ? err.key : "error.image")); }
            setAdding(false);
          }}
        />
        <Button variant="outline" disabled={adding || item.photos.length >= 6} aria-label={`${t("insp.addPhoto")}: ${room}`} onClick={() => picker.current?.click()}>{adding ? <Loader2 className="animate-spin" /> : <Camera />}{t("insp.addPhoto")}</Button>
      </CardContent>
    </Card>
  );
}

function Draft({ inspection: i }: { inspection: Inspection }) {
  const { t, state, send, busy, date } = useApp();
  const router = useRouter();
  const [form, setForm] = useState({ on: i.on, meters: i.meters, keys: i.keys, note: i.note });
  const [removing, setRemoving] = useState(false);
  // A new renter starts with a clean slate; only later inspections are compared with the move-in.
  const old = i.kind === "in" ? undefined : before(state, i);
  const done = i.items.filter((x) => x.condition).length;
  const save = () => send({ type: "inspection.save", inspectionId: i.id, ...form });
  return (
    <>
      {old && <p className="rounded-lg bg-accent p-3 text-sm text-accent-foreground">{t("insp.compare", { date: date(old.on) })}</p>}
      {i.items.map((item) => <RoomForm key={item.id} inspection={i} item={item} was={old?.items.find((x) => x.id === item.id)} />)}
      <Card className="gap-3 py-4">
        <CardHeader className="px-4"><CardTitle><h2>{t("insp.meters")}</h2></CardTitle></CardHeader>
        <CardContent className="grid gap-4 px-4 sm:grid-cols-3" onBlur={() => { if (form.on && JSON.stringify(form) !== JSON.stringify({ on: i.on, meters: i.meters, keys: i.keys, note: i.note })) void save(); }}>
          {METERS.map((m) => <Field key={m} id={m} label={t(`meter.${m}`)}><Input id={m} inputMode="decimal" maxLength={30} value={form.meters[m] ?? ""} onChange={(e) => setForm({ ...form, meters: { ...form.meters, [m]: e.target.value } })} /></Field>)}
          <Field id="on" label={t("insp.on")}><Input id="on" type="date" required value={form.on} onChange={(e) => setForm({ ...form, on: e.target.value })} /></Field>
          <div className="sm:col-span-2"><Field id="keys" label={t("insp.keys")}><Input id="keys" maxLength={200} value={form.keys} onChange={(e) => setForm({ ...form, keys: e.target.value })} /></Field></div>
          <div className="sm:col-span-3"><Field id="remarks" label={t("insp.remarks")}><Textarea id="remarks" rows={2} maxLength={1000} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></Field></div>
        </CardContent>
      </Card>
      <div className="sticky bottom-(--bar) z-10 -mx-1 space-y-2 rounded-xl border bg-card p-3 shadow-lg">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1"><p className="text-sm font-medium" role="status">{t("insp.progress", { n: done, all: i.items.length })}</p><div aria-hidden className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full bg-success" style={{ width: `${(done / i.items.length) * 100}%` }} /></div></div>
          <Button disabled={busy || done < i.items.length} onClick={async () => { if ((await save()) && (await send({ type: "inspection.finish", inspectionId: i.id }))) { toast.success(t("insp.finished")); window.scrollTo({ top: 0 }); } }}><CircleCheck />{t("insp.finish")}</Button>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2"><p className="max-w-md text-sm text-muted-foreground">{t("insp.finishHelp")}</p><Button variant="ghost" className="text-destructive" onClick={() => setRemoving(true)}><Trash2 />{t("insp.remove")}</Button></div>
      {removing && <ConfirmDialog title={t("insp.remove")} text={t("insp.removeText")} onClose={() => setRemoving(false)} onConfirm={async () => { if (await send({ type: "inspection.remove", inspectionId: i.id })) router.push(PATHS.admin.inspections); }} />}
    </>
  );
}

function Report({ inspection: i }: { inspection: Inspection }) {
  const { t, say, state, actor, send, date } = useApp();
  const [repair, setRepair] = useState<InspectionItem>();
  const old = i.kind === "in" ? undefined : before(state, i);
  const manager = actor.role === "manager";
  const facts = [...METERS.map((m) => [t(`meter.${m}`), i.meters[m]] as const), [t("insp.keys"), i.keys] as const, [t("insp.remarks"), i.note] as const].filter(([, v]) => v);
  return (
    <>
      {old && <p className="text-sm text-muted-foreground">{t("insp.compare", { date: date(old.on) })}</p>}
      <ul className="divide-y rounded-xl border bg-card">
        {i.items.map((x) => {
          const was = old?.items.find((o) => o.id === x.id);
          const worse = was?.condition && x.condition && WORSE[x.condition] > WORSE[was.condition];
          return (
            <li key={x.id} className="space-y-2 p-4">
              <div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold">{say(x.name)}</h2>{x.condition && <Tag tone={CONDITION_TONE[x.condition]}>{t(`cond.${x.condition}`)}</Tag>}{worse && <span className="flex items-center gap-1 text-sm font-medium text-destructive"><TriangleAlert aria-hidden className="size-4" />{t("insp.worse")}</span>}</div>
              {say(x.note) && <p className="text-sm whitespace-pre-line">{say(x.note)}</p>}
              {was?.condition && <p className="text-sm text-muted-foreground">{t("insp.wasIn", { condition: t(`cond.${was.condition}`) })}{say(was.note) && `: ${say(was.note)}`}</p>}
              {x.photos.length > 0 && <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">{x.photos.map((p, n) => <StoredImage key={p.id} file={p} alt={t("insp.photo", { n: n + 1, room: say(x.name) })} className="aspect-square w-full rounded-lg border object-cover" />)}</div>}
              {manager && x.condition !== "good" && <Button size="sm" variant="outline" className="print:hidden" aria-label={`${t("insp.logRepair")}: ${say(x.name)}`} onClick={() => setRepair(x)}><Wrench />{t("insp.logRepair")}</Button>}
            </li>
          );
        })}
      </ul>
      {facts.length > 0 && <dl className="grid gap-x-6 gap-y-3 rounded-xl border bg-card p-4 text-sm sm:grid-cols-2">{facts.map(([k, v]) => <div key={k}><dt className="text-muted-foreground">{k}</dt><dd className="font-medium whitespace-pre-line">{v}</dd></div>)}</dl>}
      <Signatures signers={i.renterIds} signatures={i.signatures} />
      {!manager && i.renterIds.includes(actor.id) && !i.signatures.some((s) => s.residentId === actor.id) && <SignCard remark text={t("insp.signText")} onSign={(name, remark) => send({ type: "inspection.sign", inspectionId: i.id, name, remark })} />}
      {repair && <LogRepairDialog homeId={i.homeId} roomId={repair.id} description={say(repair.note)} onClose={() => setRepair(undefined)} />}
    </>
  );
}

function View({ id }: { id: string }) {
  const { t, state, actor, send, busy, date } = useApp();
  const i = state.inspections.find((x) => x.id === id);
  const home = state.homes.find((h) => h.id === i?.homeId);
  if (!i || !home) return <Empty>{t("error.notFound")}</Empty>;
  const manager = actor.role === "manager";
  const names = i.renterIds.map((r) => state.residents.find((x) => x.id === r)?.name).filter(Boolean).join(", ");
  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 sheet">
      <div className="flex flex-wrap justify-between gap-2 print:hidden">
        <Button asChild variant="ghost" size="sm" className="-ml-2 lg:hidden"><Link href={manager ? PATHS.admin.inspections : PATHS.documents}><ArrowLeft />{t(manager ? "insp.back" : "doc.back")}</Link></Button>
        {i.doneAt && <div className="flex gap-2">{manager && !i.signatures.length && <Button variant="outline" disabled={busy} onClick={() => send({ type: "inspection.reopen", inspectionId: i.id })}><Pencil />{t("insp.reopen")}</Button>}<Button variant="outline" size="icon" aria-label={t("stmt.print")} onClick={() => window.print()}><Printer /></Button></div>}
      </div>
      <header>
        <h1 className="text-2xl font-bold tracking-tight">{t("insp.report", { kind: t(`inspKind.${i.kind}`), address: addressOf(home) })}</h1>
        <p className="text-muted-foreground">{[date(i.on), names].filter(Boolean).join(" · ")}</p>
      </header>
      {i.doneAt ? <Report inspection={i} /> : <Draft key={i.id} inspection={i} />}
    </div>
  );
}

export const InspectionPage = () => <RecordPage>{(id) => <View id={id} />}</RecordPage>;
