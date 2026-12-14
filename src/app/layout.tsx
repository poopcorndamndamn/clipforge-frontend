import type { Metadata, Viewport } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import "@fontsource-variable/inter-tight";
import { Providers } from "@/components/providers";
import { INTRO_SEEN } from "@/lib/intro-seen-script";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "CLIPFORGE", template: "%s · CLIPFORGE" },
  description: "Turn long video into short clips: transcripts, AI-ranked moments, captions and MP4 exports.",
};
export const viewport: Viewport = { themeColor: "#0a0a0a", colorScheme: "dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`} suppressHydrationWarning>
      <head>
        {/* CSP allows this exact script by content hash (src/lib/csp.ts), not by nonce, so this page stays fully
            static/prerenderable — see intro-seen-script.ts before editing the string below. */}
        <script dangerouslySetInnerHTML={{ __html: INTRO_SEEN }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
