"use client";

import { useEffect, useRef, useState } from "react";
import { FILE_TYPES, MAX_FILE } from "@/core/papers";
import type { FileRef } from "@/core/types";
import { newId } from "@/lib/utils";
import { useApp } from "./app";
import { AppError, call } from "./backends";
import { store } from "./demo-files";
import { shrinkImage } from "./image";
import type { State, Lang } from "@/core/types";

async function put(live: boolean, blob: Blob): Promise<FileRef> {
  if (live) return call<FileRef>("/api/files", { method: "POST", body: blob, headers: { "content-type": blob.type } });
  const id = newId();
  await store("readwrite", (s) => s.put(blob, id)).catch(() => { throw new AppError("error.storage"); });
  return { id, mime: blob.type, size: blob.size };
}

async function get(live: boolean, file: FileRef, state: State, lang: Lang): Promise<Blob | null> {
  const { id } = file;
  if (!live && id.startsWith("sample-")) return (await import("./samples")).sampleFile(file, state, lang).catch(() => null);
  if (!live) return (await store<Blob | undefined>("readonly", (s) => s.get(id)).catch(() => undefined)) ?? null;
  const res = await fetch(`/api/files/${encodeURIComponent(id)}`).catch(() => null);
  return res?.ok ? res.blob() : null;
}

export function useFiles() {
  const live = useApp().session?.mode === "live";
  return {
    save(file: File) {
      if (!FILE_TYPES.includes(file.type) || !file.size || file.size > MAX_FILE) throw new AppError("error.file");
      return put(live, file);
    },
    /** Phone photos are large and can hold a location: made smaller, and redrawn without it. */
    async savePhoto(file: File) {
      const data = await shrinkImage(file, 1600, 900_000);
      return put(live, new Blob([Uint8Array.from(atob(data.split(",")[1]), (c) => c.charCodeAt(0))], { type: "image/jpeg" }));
    },
  };
}

/** The content of a stored file: undefined while loading, null when it is not here. */
export function useFile(file: FileRef | undefined): Blob | null | undefined {
  const { session, state, lang } = useApp();
  const live = session?.mode === "live";
  const [found, setFound] = useState<{ key: string; blob: Blob | null }>();
  // The sample files are written from the records, as they are when someone opens one.
  const now = useRef(state);
  useEffect(() => { now.current = state; });
  const id = file?.id, mime = file?.mime;
  const key = `${id} ${id?.startsWith("sample-") ? lang : ""}`;
  useEffect(() => {
    if (!id || !mime) return;
    let gone = false;
    get(live, { id, mime, size: 0 }, now.current, lang).then((blob) => { if (!gone) setFound({ key, blob }); });
    return () => { gone = true; };
  }, [id, mime, live, key, lang]);
  return found?.key === key ? found.blob : undefined;
}

/** The address of a file for this page. */
export function useBlobUrl(blob: Blob | null | undefined): string | null | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob) return;
    const made = URL.createObjectURL(blob);
    setUrl(made);
    return () => { URL.revokeObjectURL(made); setUrl(undefined); };
  }, [blob]);
  return blob === null ? null : url;
}
export const useFileUrl = (file: FileRef | undefined) => useBlobUrl(useFile(file));

/** Saves a file on the device of the reader. */
export function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name.replace(/[\\/:*?"<>|]+/g, "-").trim();
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}
