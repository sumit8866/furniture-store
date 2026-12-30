import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import "@fontsource-variable/bricolage-grotesque/index.css";
import "@fontsource-variable/hanken-grotesk/index.css";
import "./globals.css";
import { RouteProgress } from "@/components/route-progress";
import { Toaster } from "@/components/toaster";
import { brand, siteUrl } from "@/config/brand";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: `${brand.name}: ${brand.tagline}`, template: `%s | ${brand.name}` },
  description: brand.description,
  openGraph: { siteName: brand.name, type: "website", locale: "en_IN" },
};

export const viewport: Viewport = { themeColor: "#12343b" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Prices and stock change at any time, so every page is made fresh for each visit.
  await connection();
  return (
    <html lang="en-IN">
      <body>
        <a className="skip" href="#main">Skip to content</a>
        <RouteProgress />
        {children}
        <Toaster />
      </body>
    </html>
  );
}
