import type { Lang } from "@/core/types";
import { Site } from "@/site/site";

export default async function SitePage({ params }: { params: Promise<{ lang?: string[] }> }) {
  return <Site lang={((await params).lang?.[0] ?? "en") as Lang} />;
}
