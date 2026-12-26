import type { Metadata, Viewport } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { ThemeProvider } from "next-themes";
import { AppProvider } from "@/client/app";
import { LOOK_SCRIPT } from "@/lib/look-script";
import { Toaster } from "@/components/ui/sonner";
import "../globals.css";

const BASE = process.env.STATIC_DEMO ? (process.env.PAGES_BASE_PATH ?? "") : "";

export const metadata: Metadata = {
  title: "Open Property Manager",
  description: "Open-source property management with an AI service agent: repairs, contractors, leases, rent and invoices in one place.",
  // Plain files with relative addresses, so installing also works from a folder on static hosting.
  manifest: `${BASE}/manifest.webmanifest`,
  icons: { icon: `${BASE}/icon.svg`, apple: `${BASE}/icons/apple.png` },
  appleWebApp: { capable: true, title: "Property Manager", statusBarStyle: "default" },
};
export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#ffffff" }, { media: "(prefers-color-scheme: dark)", color: "#121a2c" }],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${GeistSans.variable} ${GeistMono.variable} font-sans antialiased`}>
        <script dangerouslySetInnerHTML={{ __html: LOOK_SCRIPT }} />
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem disableTransitionOnChange>
          <AppProvider>{children}</AppProvider>
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
