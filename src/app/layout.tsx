import type { Metadata, Viewport } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { Bodoni_Moda } from "next/font/google";
import { Providers } from "@/components/providers";
import "./globals.css";

// Type system: Bodoni Moda (a high-contrast didone with real optical sizes) is the display and wordmark face,
// its italic carries emphasis; Geist is the working UI face and Geist Mono sets timecodes. next/font
// self-hosts every file at build time, which keeps the strict `font-src 'self'` CSP intact.
const bodoni = Bodoni_Moda({ subsets: ["latin"], style: ["normal", "italic"], axes: ["opsz"], variable: "--font-bodoni", display: "swap" });

export const metadata: Metadata = {
  title: { default: "CLIPFORGE", template: "%s · CLIPFORGE" },
  description: "Rights-aware video repurposing for agencies, networks and publishers.",
};
export const viewport: Viewport = { themeColor: "#060608", colorScheme: "dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable} ${bodoni.variable}`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
