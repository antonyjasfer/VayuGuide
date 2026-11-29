import { Inter } from "next/font/google";
import { headers } from "next/headers";
import type { Metadata, Viewport } from "next";
import type { JSX, ReactNode } from "react";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "VayuGuide — Urban Air Quality & Winter Smog Assistant",
  description:
    "Real-time Indian CPCB AQI advisor providing low-emission daily routines, indoor air quality hacks, and quantified health and emission impact for Indian households.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8fafc" },
    { media: "(prefers-color-scheme: dark)", color: "#020617" },
  ],
};

/** Root HTML shell: sets `lang`, the Inter font variable and global styles. */
export default async function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>): Promise<JSX.Element> {
  // Reading request headers opts every page into per-request rendering, which is what lets
  // Next.js stamp the proxy's CSP nonce onto its scripts (static HTML could not carry it).
  await headers();
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">{children}</body>
    </html>
  );
}
