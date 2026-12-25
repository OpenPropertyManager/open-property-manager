"use client";

import { Check, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/client/app";
import { Empty, Field, PageHeader, Tag } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { addressOf } from "@/core/text";
import type { Repeat, Task } from "@/core/types";

const REPEATS: Repeat[] = ["none", "month", "quarter", "year"];
const ANY = "any";

function TaskDialog({ task, onClose }: { task?: Task; onClose: () => void }) {
  const { t, say, state, send, busy } = useApp();
  const [homeId, setHomeId] = useState(task?.homeId ?? ANY);
  const [repeat, setRepeat] = useState<Repeat>(task?.repeat ?? "none");
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            if (await send({ type: "task.save", task: { id: task?.id, title: String(f.get("title")), due: String(f.get("due")), homeId: homeId === ANY ? undefined : homeId, repeat } })) { toast.success(t("common.saved")); onClose(); }
          }}
        >
          <DialogHeader><DialogTitle>{t(task ? "task.edit" : "task.new")}</DialogTitle><DialogDescription>{t("task.subtitle")}</DialogDescription></DialogHeader>
          <Field id="title" label={t("task.what")}><Input id="title" name="title" required maxLength={120} defaultValue={say(task?.title)} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="due" label={t("task.due")}><Input id="due" name="due" type="date" required defaultValue={task?.due ?? new Date().toISOString().slice(0, 10)} /></Field>
            <Field id="repeat" label={t("task.repeat")}><Select value={repeat} onValueChange={(v) => setRepeat(v as Repeat)}><SelectTrigger id="repeat" className="w-full"><SelectValue /></SelectTrigger><SelectContent>{REPEATS.map((r) => <SelectItem key={r} value={r}>{t(`repeat.${r}`)}</SelectItem>)}</SelectContent></Select></Field>
          </div>
          <Field id="home" label={t("task.home")}><Select value={homeId} onValueChange={setHomeId}><SelectTrigger id="home" className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value={ANY}>{t("task.noHome")}</SelectItem>{state.homes.map((h) => <SelectItem key={h.id} value={h.id}>{addressOf(h)}</SelectItem>)}</SelectContent></Select></Field>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>{t("common.cancel")}</Button><Button type="submit" disabled={busy}>{t("common.save")}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function TasksPage() {
  const { t, say, state, send, busy, date } = useApp();
  const [editing, setEditing] = useState<Task | "new">();
  const today = new Date().toISOString().slice(0, 10);
  const open = state.tasks.filter((x) => !x.done).sort((a, b) => a.due.localeCompare(b.due));
  const finished = state.tasks.filter((x) => x.done).sort((a, b) => (b.lastDone ?? "").localeCompare(a.lastDone ?? ""));
  const sub = (x: Task) => {
    const home = state.homes.find((h) => h.id === x.homeId);
    return [date(x.done ? x.lastDone! : x.due), home && addressOf(home), x.repeat !== "none" && t(`repeat.${x.repeat}`), !x.done && x.lastDone && t("task.last", { date: date(x.lastDone) })].filter(Boolean).join(" · ");
  };
  const remove = (x: Task) => <Button size="icon" variant="ghost" disabled={busy} aria-label={`${t("common.remove")}: ${say(x.title)}`} onClick={() => send({ type: "task.remove", taskId: x.id })}><Trash2 /></Button>;
  return (
    <div className="space-y-6">
      <PageHeader title={t("task.title")} subtitle={t("task.subtitle")}><Button onClick={() => setEditing("new")}><Plus />{t("task.new")}</Button></PageHeader>
      <Card><CardContent className="px-3 md:px-6">
        {open.length === 0 ? <Empty>{t("task.empty")}</Empty> : (
          <ul className="divide-y">{open.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
              <div className="min-w-0 flex-1 basis-52"><p className="font-medium">{say(x.title)} {x.due < today && <Tag tone="red">{t("task.late")}</Tag>}</p><p className="text-sm text-muted-foreground">{sub(x)}</p></div>
              <div className="flex items-center gap-1">
                <Button size="sm" variant="outline" disabled={busy} aria-label={`${t("task.done")}: ${say(x.title)}`} onClick={async () => { const s = await send({ type: "task.done", taskId: x.id }); const next = s?.tasks.find((y) => y.id === x.id); if (next) toast.success(next.done ? t("task.doneOk") : t("task.next", { date: date(next.due) })); }}><Check />{t("task.done")}</Button>
                <Button size="icon" variant="ghost" aria-label={`${t("common.edit")}: ${say(x.title)}`} onClick={() => setEditing(x)}><Pencil /></Button>{remove(x)}
              </div>
            </li>
          ))}</ul>
        )}
      </CardContent></Card>
      {finished.length > 0 && (
        <Card className="gap-2"><CardHeader><CardTitle>{t("task.finished")}</CardTitle></CardHeader><CardContent>
          <ul className="divide-y">{finished.slice(0, 50).map((x) => <li key={x.id} className="flex items-center justify-between gap-3 py-1.5 text-sm"><span>{say(x.title)}<span className="block text-muted-foreground">{sub(x)}</span></span>{remove(x)}</li>)}</ul>
        </CardContent></Card>
      )}
      {editing && <TaskDialog task={editing === "new" ? undefined : editing} onClose={() => setEditing(undefined)} />}
    </div>
  );
}
