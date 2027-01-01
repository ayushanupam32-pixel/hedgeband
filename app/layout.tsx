import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { shareImage, site } from "@/lib/site";
import "./globals.css";

const jetbrains = localFont({ src: "./fonts/JetBrainsMono-latin.woff2", variable: "--font-jetbrains", weight: "100 800", display: "swap" });

export const metadata: Metadata = {
  metadataBase: site.url ? new URL(site.url) : undefined,
  title: site.title,
  description: site.description,
  robots: { index: site.searchable, follow: site.searchable },
  openGraph: { title: site.title, description: site.description, type: "website", siteName: site.name, images: [shareImage] },
  twitter: { card: "summary_large_image", title: site.title, description: site.description, images: [shareImage] },
};
export const viewport: Viewport = { themeColor: "#f7f8fa", colorScheme: "light" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${jetbrains.variable}`}>
      <body>{children}</body>
    </html>
  );
}
