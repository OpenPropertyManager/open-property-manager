import type { Metadata } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { ThemeProvider } from "next-themes";
import { AppProvider } from "@/client/app";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

export const metadata: Metadata = {
  title: "Open Property Manager",
  description: "Open-source property management with an AI service agent: repairs, contractors, leases, rent and invoices in one place.",
  ...(process.env.SITE_URL && {
    metadataBase: new URL(process.env.SITE_URL),
    openGraph: { type: "website", title: "Open Property Manager", description: "Open-source property management with an AI service agent", images: [`${process.env.SITE_URL.replace(/\/$/, "")}/social.png`] },
    twitter: { card: "summary_large_image" },
  }),
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${GeistSans.variable} ${GeistMono.variable} font-sans antialiased`}>
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} disableTransitionOnChange>
          <AppProvider>{children}</AppProvider>
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
