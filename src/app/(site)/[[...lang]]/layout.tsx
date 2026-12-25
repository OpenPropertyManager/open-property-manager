import type { Metadata } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import type { Lang } from "@/core/types";
import { COPY } from "@/site/content";
import "../../globals.css";

type Props = { params: Promise<{ lang?: string[] }> };
const langOf = async ({ params }: Props) => ((await params).lang?.[0] ?? "en") as Lang;

/** English at /, Dutch at /nl and Turkish at /tr. */
export const dynamicParams = false;
export const generateStaticParams = () => [{ lang: [] }, { lang: ["nl"] }, { lang: ["tr"] }];

export async function generateMetadata(props: Props): Promise<Metadata> {
  const lang = await langOf(props);
  const { title, description } = COPY[lang];
  const site = process.env.SITE_URL?.replace(/\/$/, "");
  if (!site) return { title, description };
  const url = (l: Lang) => (l === "en" ? `${site}/` : `${site}/${l}/`);
  return {
    title, description, metadataBase: new URL(site),
    alternates: { canonical: url(lang), languages: { en: url("en"), nl: url("nl"), tr: url("tr"), "x-default": url("en") } },
    openGraph: { type: "website", title, description, url: url(lang), siteName: "Open Property Manager", images: [`${site}/social.png`] },
    twitter: { card: "summary_large_image" },
  };
}

export default async function SiteLayout(props: Props & { children: React.ReactNode }) {
  return (
    <html lang={await langOf(props)} className="scroll-smooth motion-reduce:scroll-auto">
      <body className={`${GeistSans.variable} ${GeistMono.variable} bg-card font-sans text-foreground antialiased`}>{props.children}</body>
    </html>
  );
}
