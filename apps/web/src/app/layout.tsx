import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Inter } from "next/font/google";
import { Providers } from "@/components/providers";
import { MicrosoftClarity } from "@/components/microsoft-clarity";
import { PwaServiceWorker } from "@/components/pwa-service-worker";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
/** Condensed road-signage face for titles and headline figures. */
const barlow = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-display",
});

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
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.variable} ${barlow.variable}`} suppressHydrationWarning>
        <PwaServiceWorker />
        <MicrosoftClarity />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
