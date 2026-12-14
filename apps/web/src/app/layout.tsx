import type { Metadata, Viewport } from "next";
import { Overpass } from "next/font/google";
import { Providers } from "@/components/providers";
import { MicrosoftClarity } from "@/components/microsoft-clarity";
import { PwaServiceWorker } from "@/components/pwa-service-worker";
import "./globals.css";

/** Skyarc brand face. Drawn from road signage, so it stays clear at a glance. */
const overpass = Overpass({ subsets: ["latin"], variable: "--font-sans", display: "swap" });

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#000000" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "Skyarc Atlas",
  description: "DOOH Location Intelligence, Vendor Management, and Media Planning Platform",
  manifest: "/manifest.webmanifest",
  applicationName: "Atlas",
  formatDetection: {
    telephone: false,
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={overpass.variable} suppressHydrationWarning>
      <body className="font-sans" suppressHydrationWarning>
        <PwaServiceWorker />
        <MicrosoftClarity />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
