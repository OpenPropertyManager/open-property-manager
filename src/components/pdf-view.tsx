"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { useApp } from "@/client/app";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

/** Loaded only when someone opens a PDF. It draws pages itself, so it also works on phones, where browsers can't show a PDF inside a page. */
async function reader() {
  const pdf = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdf.GlobalWorkerOptions.workerPort ??= new Worker(new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url), { type: "module" });
  return pdf;
}

function Page({ doc, n }: { doc: PDFDocumentProxy; n: number }) {
  const { t } = useApp();
  const holder = useRef<HTMLDivElement>(null);
  const [text, setText] = useState("");
  const [shape, setShape] = useState(842 / 595);
  const [near, setNear] = useState(n === 1);

  // Pages further down wait until they are almost in view.
  useEffect(() => {
    const seen = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) setNear(true); }, { rootMargin: "600px" });
    seen.observe(holder.current!);
    return () => seen.disconnect();
  }, []);

  useEffect(() => {
    if (!near) return;
    let gone = false;
    let task: { cancel: () => void } | undefined;
    void (async () => {
      const page = await doc.getPage(n);
      if (gone || !holder.current) return;
      const base = page.getViewport({ scale: 1 });
      setShape(base.height / base.width);
      const wide = holder.current.clientWidth;
      const viewport = page.getViewport({ scale: (Math.max(wide, 300) / base.width) * Math.min(3, Math.max(2, window.devicePixelRatio || 1)) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      canvas.className = "block h-auto w-full";
      canvas.setAttribute("aria-hidden", "true");
      const drawing = page.render({ canvas, viewport });
      task = drawing;
      await drawing.promise;
      if (gone) return;
      holder.current?.replaceChildren(canvas);
      const content = await page.getTextContent();
      if (!gone) setText(content.items.map((i) => ("str" in i ? i.str + (i.hasEOL ? "\n" : " ") : "")).join(""));
    })().catch(() => {}); // a page that was closed while it was drawing
    return () => { gone = true; task?.cancel(); };
  }, [doc, n, near]);

  return (
    <div role="group" aria-label={t("file.page", { n, total: doc.numPages })} className="overflow-hidden rounded-lg border bg-white shadow-sm">
      <div ref={holder} style={{ aspectRatio: `1 / ${shape}` }} data-testid={`pdf-page-${n}`} />
      {/* A drawing can't be read aloud, so the words are here as well. */}
      <p className="sr-only">{text}</p>
    </div>
  );
}

const FIRST = 20;
export function PdfView({ blob }: { blob: Blob }) {
  const { t } = useApp();
  const [doc, setDoc] = useState<PDFDocumentProxy | null>();
  const [all, setAll] = useState(false);
  useEffect(() => {
    let gone = false;
    let close: (() => unknown) | undefined;
    void (async () => {
      const [pdf, data] = await Promise.all([reader(), blob.arrayBuffer()]);
      if (gone) return;
      const task = pdf.getDocument({ data, enableXfa: false });
      close = () => task.destroy();
      const made = await task.promise;
      if (!gone) setDoc(made);
    })().catch(() => { if (!gone) setDoc(null); });
    return () => { gone = true; void close?.(); setDoc(undefined); setAll(false); };
  }, [blob]);

  if (doc === undefined) return <div role="status"><span className="sr-only">{t("file.loading")}</span><Skeleton className="aspect-[1/1.41] w-full" /></div>;
  if (doc === null) return <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">{t("file.noPreview")}</p>;
  const shown = all ? doc.numPages : Math.min(FIRST, doc.numPages);
  return (
    <div className="space-y-4">
      {Array.from({ length: shown }, (_, i) => <Page key={i} doc={doc} n={i + 1} />)}
      {shown < doc.numPages && <Button variant="outline" onClick={() => setAll(true)}>{t("file.more", { n: doc.numPages })}</Button>}
    </div>
  );
}
