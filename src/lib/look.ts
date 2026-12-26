"use client";

import { useSyncExternalStore } from "react";

/** How the app looks for this person, on this device. The first value of each option is the default. */
export const LOOK = {
  accent: ["blue", "indigo", "violet", "ocean", "teal", "green", "orange", "pink"],
  font: ["inter", "geist", "system"],
  size: ["default", "small", "large"],
  side: ["dark", "light", "accent"],
  menu: ["expanded", "collapsed"],
  width: ["fluid", "boxed"],
  header: ["fixed", "static"],
  density: ["comfortable", "compact"],
  radius: ["rounded", "medium", "sharp"],
} as const;
export type LookKey = keyof typeof LOOK;
export type Look = { [K in LookKey]: (typeof LOOK)[K][number] };

export const DEFAULT_LOOK = Object.fromEntries(Object.entries(LOOK).map(([k, v]) => [k, v[0]])) as Look;
export const PRESETS = {
  standard: {},
  ocean: { accent: "ocean", side: "accent" },
  forest: { accent: "green", side: "light", radius: "medium" },
  sunset: { accent: "orange", radius: "rounded" },
  office: { accent: "indigo", side: "light", density: "compact", radius: "sharp" },
  bold: { accent: "violet", side: "accent", size: "large" },
} as const satisfies Record<string, Partial<Look>>;

const STORE = "property-manager-look";
const valid = (saved: unknown): Look => {
  const s = (saved && typeof saved === "object" ? saved : {}) as Record<string, unknown>;
  return Object.fromEntries(Object.entries(LOOK).map(([k, v]) => [k, (v as readonly unknown[]).includes(s[k]) ? s[k] : v[0]])) as Look;
};

let current: Look | null = null;
const listeners = new Set<() => void>();
const show = (look: Look) => { for (const [k, v] of Object.entries(look)) document.documentElement.setAttribute(`data-${k}`, v); };
function read(): Look {
  if (current) return current;
  try {
    current = valid(JSON.parse(localStorage.getItem(STORE) ?? "null"));
  } catch {
    current = DEFAULT_LOOK;
  }
  return current;
}
export function setLook(patch: Partial<Look>) {
  current = { ...read(), ...patch };
  show(current);
  try {
    localStorage.setItem(STORE, JSON.stringify(current));
  } catch {
    // Private mode: the choice lasts until the page closes.
  }
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  const other = (e: StorageEvent) => { if (e.key === STORE) { current = null; show(read()); l(); } };
  listeners.add(l);
  window.addEventListener("storage", other);
  return () => { listeners.delete(l); window.removeEventListener("storage", other); };
};
export const useLook = () => useSyncExternalStore(subscribe, read, () => DEFAULT_LOOK);
