"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import type { Actor, Command, Lang, State, Text } from "@/core/types";
import { NO_RECORDS } from "@/core/records";
import { initialState } from "@/core/seed";
import { balanceOf } from "@/core/rent";
import { dayOf } from "@/core/time";
import { WorkflowError } from "@/core/kit";
import { formatAgo, formatDate, formatMoney, formatMonth, formatTime, say, type Key } from "@/i18n/catalog";
import { STATIC_DEMO } from "@/lib/project";
import { usePath } from "@/lib/use-path";
import { newId } from "@/lib/utils";
import { Problem } from "@/components/problem";
import { clearDemoFiles } from "./demo-files";
import { AppError, call, demoStorage, demoView, runDemo, type Session } from "./backends";

type Params = Record<string, Text | number>;
/** `state` is null when nothing changed since the version we asked about. */
type Live = { rev: number; state: State | null };
type App = {
  ready: boolean;
  session: Session | null;
  /** What the current person may see. */
  state: State;
  /** Demo only: everything, so the demo can point at the next step in another role. */
  all: State | null;
  /** The day it is for the organisation, YYYY-MM-DD. */
  readonly today: string;
  actor: Actor;
  lang: Lang;
  busy: boolean;
  setLang: (lang: Lang) => void;
  /** Demo only: become someone else and open a page of theirs. */
  switchTo: (actor: Actor, path: string) => void;
  /** True while that page is loading, so the access guard does not redirect. */
  moving: boolean;
  reset: () => void;
  refresh: () => Promise<void>;
  send: (command: Command) => Promise<State | null>;
  /** Demo only: records a practice payment, as the payment provider would. */
  payInDemo: ((invoiceId: string) => Promise<State | null>) | null;
  t: (key: Key, params?: Params) => string;
  say: (text: Text | undefined) => string;
  money: (cents: number) => string;
  date: (iso: string) => string;
  time: (iso: string) => string;
  month: (month: string) => string;
  ago: (iso: string) => string;
};

const Ctx = createContext<App | null>(null);
export const useApp = () => {
  const app = useContext(Ctx);
  if (!app) throw new Error("useApp needs <AppProvider>");
  return app;
};

const LANG = "property-manager-lang";
const isLang = (l: string | null): l is Lang => l === "en" || l === "nl";
const NOBODY: Actor = { role: "tenant", id: "" };

export function AppProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [data, setData] = useState<State | null>(null);
  const [actor, setActor] = useState<Actor>(NOBODY);
  const [lang, setLangState] = useState<Lang>("en");
  const [busy, setBusy] = useState(false);
  const [moving, setMoving] = useState(false);
  const [failed, setFailed] = useState(false);
  const router = useRouter();
  const pathname = usePath();
  const latest = useRef<State | null>(null);
  /** Live only: the version of the data on screen, so an older answer never replaces a newer one. */
  const rev = useRef(-1);
  const langRef = useRef<Lang>("en");

  const put = useCallback((s: State) => {
    latest.current = s;
    setData(s);
  }, []);

  const putLive = useCallback((r: Live) => {
    if (!r.state || r.rev < rev.current) return;
    rev.current = r.rev;
    put(r.state);
  }, [put]);

  // Opening a page also fetches what others changed.
  const live = session?.mode === "live" && session.actor !== null;
  useEffect(() => {
    setMoving(false);
    if (live) call<Live>(`/api/state?rev=${rev.current}`).then(putLive).catch(() => {});
  }, [pathname, live, putLive]);

  const setLang = useCallback((l: Lang) => {
    langRef.current = l;
    setLangState(l);
    document.documentElement.lang = l;
    try {
      localStorage.setItem(LANG, l);
    } catch {
      // Private mode: the choice lasts until the page closes.
    }
  }, []);

  const refresh = useCallback(async () => {
    const demo: Session = { mode: "demo", model: null };
    // When the server can't answer, say so. Never show the made-up records of the demo instead.
    const s = STATIC_DEMO ? demo : await call<Session>("/api/session");
    if (s.mode === "demo") {
      const saved = demoStorage.load();
      put(saved);
      setActor(demoStorage.loadActor(saved));
    } else if (s.actor) {
      rev.current = -1;
      putLive(await call<Live>("/api/state"));
      setActor(s.actor);
    } else {
      put({ ...initialState(new Date(0)), ...NO_RECORDS });
      setActor(NOBODY);
    }
    setSession(s);
    setFailed(false);
  }, [put, putLive]);

  useEffect(() => {
    // English, unless someone chose Dutch before or follows a link from the Dutch website or a Dutch email.
    let saved = new URLSearchParams(window.location.search).get("lang");
    try {
      saved ??= localStorage.getItem(LANG);
    } catch {
      // Blocked storage: English.
    }
    setLang(isLang(saved) ? saved : "en");
    refresh().catch(() => setFailed(true));
  }, [refresh, setLang]);

  // Keep other tabs (demo) and other people's changes (live) visible.
  useEffect(() => {
    if (!session) return;
    if (session.mode === "demo") {
      const onStorage = (e: StorageEvent) => {
        if (e.key !== demoStorage.key) return;
        const saved = demoStorage.load();
        put(saved);
        setActor((a) => demoStorage.person(a, saved));
      };
      window.addEventListener("storage", onStorage);
      return () => window.removeEventListener("storage", onStorage);
    }
    if (!session.actor) return;
    const poll = () => {
      if (document.visibilityState === "visible") call<Live>(`/api/state?rev=${rev.current}`).then(putLive).catch(() => {});
    };
    const timer = setInterval(poll, 10_000);
    window.addEventListener("focus", poll);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", poll);
    };
  }, [session, put, putLive]);

  const send = useCallback(
    async (command: Command, as: Actor = actor) => {
      if (!session || !latest.current) return null;
      setBusy(true);
      try {
        if (session.mode === "live") {
          putLive(await call<Live>("/api/command", { method: "POST", body: JSON.stringify(command) }));
          return latest.current;
        }
        const next = await runDemo(() => latest.current!, as, command, Boolean(session.model));
        put(next);
        // What this person may see, the same as a server answers.
        return demoView(next, as);
      } catch (e) {
        const key: Key = e instanceof WorkflowError || e instanceof AppError ? e.key : "error.unknown";
        if (key === "error.unknown") console.error(e);
        toast.error(say({ k: key }, langRef.current));
        return null;
      } finally {
        setBusy(false);
      }
    },
    [actor, session, put, putLive],
  );

  const value = useMemo<App | null>(() => {
    const all = data ?? initialState(new Date(0));
    const demo = session?.mode === "demo";
    return {
      ready: Boolean(session && data),
      session,
      state: demo ? demoView(all, actor) : all,
      all: demo ? all : null,
      get today() { return dayOf(new Date().toISOString(), all.settings.timeZone); },
      actor, lang, busy, setLang, refresh,
      send: (command) => send(command),
      payInDemo: !demo ? null : (invoiceId) => {
        const invoice = all.invoices.find((i) => i.id === invoiceId);
        if (!invoice) return Promise.resolve(null);
        return send({ type: "payment.online", invoiceId, ref: newId(), cents: balanceOf(invoice), backCents: 0, on: dayOf(new Date().toISOString(), all.settings.timeZone), reference: say({ k: "payo.reference" }, lang) }, { role: "manager", id: "m1" });
      },
      moving,
      switchTo: (next, path) => {
        setMoving(path.split(/[?#]/)[0] !== pathname);
        setActor(next);
        demoStorage.saveActor(next);
        router.push(path);
      },
      reset: () => {
        const fresh = demoStorage.reset();
        void clearDemoFiles();
        put(fresh);
        setActor(demoStorage.person(null, fresh));
      },
      t: (k, p) => say({ k, p }, lang),
      say: (text) => (text === undefined ? "" : say(text, lang)),
      money: (c) => formatMoney(c, lang),
      date: (d) => (d ? formatDate(d, lang) : ""),
      time: (d) => formatTime(d, lang),
      month: (m) => formatMonth(m, lang),
      ago: (d) => formatAgo(d, lang),
    };
  }, [session, data, actor, lang, busy, moving, pathname, router, setLang, refresh, send, put]);

  return <Ctx.Provider value={value}>{failed && !session ? <Problem lang={lang} retry={() => refresh().catch(() => setFailed(true))} /> : children}</Ctx.Provider>;
}
