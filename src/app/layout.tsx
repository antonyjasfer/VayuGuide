import type { Metadata } from "next";
import { Inter } from "next/font/google";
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

/** Root HTML shell: sets `lang`, the Inter font variable and global styles. */
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">{children}</body>
    </html>
  );
}
