"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import type { Actor, Command, Lang, State, Text } from "@/core/types";
import { initialState } from "@/core/seed";
import { WorkflowError } from "@/core/workflow";
import { formatAgo, formatDate, formatMoney, formatMonth, formatTime, say, type Key } from "@/i18n/catalog";
import { STATIC_DEMO } from "@/lib/project";
import { usePath } from "@/lib/use-path";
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
const isLang = (l: string | null): l is Lang => l === "en" || l === "nl" || l === "tr";
const NOBODY: Actor = { role: "tenant", id: "" };

export function AppProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [data, setData] = useState<State | null>(null);
  const [actor, setActor] = useState<Actor>(NOBODY);
  const [lang, setLangState] = useState<Lang>("en");
  const [busy, setBusy] = useState(false);
  const [moving, setMoving] = useState(false);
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
    const s = STATIC_DEMO ? demo : await call<Session>("/api/session").catch(() => demo);
    if (s.mode === "demo") {
      put(demoStorage.load());
      setActor(demoStorage.loadActor());
    } else if (s.actor) {
      rev.current = -1;
      putLive(await call<Live>("/api/state"));
      setActor(s.actor);
    } else {
      put({ ...initialState(new Date(0)), homes: [], residents: [], contractors: [], tickets: [], leases: [], invoices: [], bills: [], entries: [], requests: [], owners: [], statements: [], tasks: [] });
      setActor(NOBODY);
    }
    setSession(s);
  }, [put, putLive]);

  useEffect(() => {
    // The website links to the demo in the language someone was reading.
    const saved = new URLSearchParams(window.location.search).get("lang") ?? localStorage.getItem(LANG);
    const browser = navigator.language.slice(0, 2);
    setLang(isLang(saved) ? saved : isLang(browser) ? browser : "en");
    refresh().catch(() => toast.error(say({ k: "error.unknown" }, langRef.current)));
  }, [refresh, setLang]);

  // Keep other tabs (demo) and other people's changes (live) visible.
  useEffect(() => {
    if (!session) return;
    if (session.mode === "demo") {
      const onStorage = (e: StorageEvent) => e.key === demoStorage.key && put(demoStorage.load());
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
    async (command: Command) => {
      if (!session || !latest.current) return null;
      setBusy(true);
      try {
        if (session.mode === "live") {
          putLive(await call<Live>("/api/command", { method: "POST", body: JSON.stringify(command) }));
          return latest.current;
        }
        const next = await runDemo(() => latest.current!, actor, command, Boolean(session.model));
        put(next);
        return next;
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
      actor, lang, busy, setLang, refresh, send,
      moving,
      switchTo: (next, path) => {
        setMoving(path.split(/[?#]/)[0] !== pathname);
        setActor(next);
        demoStorage.saveActor(next);
        router.push(path);
      },
      reset: () => {
        const fresh = initialState();
        demoStorage.save(fresh);
        put(fresh);
        const first: Actor = { role: "tenant", id: "r1" };
        setActor(first);
        demoStorage.saveActor(first);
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

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
