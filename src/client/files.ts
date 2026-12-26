"use client";

import { useEffect, useState } from "react";
import { FILE_TYPES, MAX_FILE } from "@/core/papers";
import type { FileRef } from "@/core/types";
import { useApp } from "./app";
import { AppError, call } from "./backends";
import { store } from "./demo-files";
import { shrinkImage } from "./image";

async function put(live: boolean, blob: Blob): Promise<FileRef> {
  if (live) return call<FileRef>("/api/files", { method: "POST", body: blob, headers: { "content-type": blob.type } });
  const id = crypto.randomUUID();
  await store("readwrite", (s) => s.put(blob, id)).catch(() => { throw new AppError("error.storage"); });
  return { id, mime: blob.type, size: blob.size };
}

async function get(live: boolean, id: string): Promise<Blob | null> {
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

/** The address of a stored file for this page: undefined while loading, null when it is not here. */
export function useFileUrl(file: FileRef | undefined): string | null | undefined {
  const live = useApp().session?.mode === "live";
  const [url, setUrl] = useState<string | null>();
  const id = file?.id;
  useEffect(() => {
    if (!id) return;
    let made: string | undefined;
    let gone = false;
    get(live, id).then((blob) => {
      if (gone) return;
      made = blob ? URL.createObjectURL(blob) : undefined;
      setUrl(made ?? null);
    });
    return () => { gone = true; if (made) URL.revokeObjectURL(made); setUrl(undefined); };
  }, [id, live]);
  return url;
}
