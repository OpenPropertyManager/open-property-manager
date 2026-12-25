import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <html lang="en">
      <body className={`${GeistSans.variable} font-sans antialiased`}>
        <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-4 text-center">
          <h1 className="text-2xl font-bold">This page doesn&apos;t exist</h1>
          <p lang="nl" className="text-muted-foreground">Deze pagina bestaat niet</p>
          <p lang="tr" className="text-muted-foreground">Bu sayfa yok</p>
          <Link className="rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground" href="/">Open Property Manager</Link>
        </main>
      </body>
    </html>
  );
}
