import { Button } from "@/components/ui/button";
import type { Lang } from "@/core/types";
import { say } from "@/i18n/catalog";

/** Shown instead of a page that can't be shown. Works without the rest of the app. */
export function Problem({ lang, retry, startOver }: { lang: Lang; retry: () => void; startOver?: () => void }) {
  return (
    <div className="flex min-h-[70dvh] flex-col items-center justify-center gap-4 p-4 text-center" role="alert">
      <h1 className="text-xl font-semibold">{say({ k: "problem.title" }, lang)}</h1>
      <p className="max-w-prose text-muted-foreground">{say({ k: startOver ? "problem.demo" : "problem.text" }, lang)}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={retry}>{say({ k: "problem.retry" }, lang)}</Button>
        {startOver && <Button variant="outline" onClick={startOver}>{say({ k: "demo.reset" }, lang)}</Button>}
      </div>
    </div>
  );
}
