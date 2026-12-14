import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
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

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Reading headers() here is what makes Next.js apply this same nonce to the inline RSC-hydration scripts it
  // generates itself -- without some dynamic API read in the tree, it has no way to learn the value set in
  // src/proxy.ts and renders those scripts with no nonce at all, so a strict CSP blocks them outright (confirmed by
  // hand: that's exactly what happened before this was added back). The unavoidable cost is that this forces every
  // page under this layout -- i.e. the whole app -- into dynamic (non-prerendered) rendering.
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`} suppressHydrationWarning>
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: INTRO_SEEN }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
