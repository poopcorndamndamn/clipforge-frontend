import type { Metadata, Viewport } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { headers } from "next/headers";
import "@fontsource-variable/inter-tight";
import { Providers } from "@/components/providers";
import { siteUrl } from "@/components/site/site-url";
import { INTRO_SEEN } from "@/lib/intro-seen-script";
import "./globals.css";

const DESCRIPTION = "Turn long video into short clips: transcripts, AI-ranked moments, captions and MP4 exports.";
const SITE = siteUrl();

export const metadata: Metadata = {
  // Share-image and canonical links resolve against this. It is never a localhost address in a production build; when no
  // address is configured the links stay relative instead of pointing at the wrong place.
  ...(SITE ? { metadataBase: new URL(SITE) } : {}),
  title: { default: "Hilitr", template: "%s · Hilitr" },
  description: DESCRIPTION,
  applicationName: "Hilitr",
  alternates: { canonical: "./" },
  openGraph: { type: "website", siteName: "Hilitr", title: "Hilitr", description: DESCRIPTION },
  twitter: { card: "summary_large_image", title: "Hilitr", description: DESCRIPTION },
};
export const viewport: Viewport = { themeColor: "#0a0a0a", colorScheme: "dark" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // src/proxy.ts sets x-nonce per request. The static GitHub Pages export has no request and no proxy, so it must not read headers.
  const nonce = process.env.NEXT_PUBLIC_STATIC_SITE === "1" ? undefined : ((await headers()).get("x-nonce") ?? undefined);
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
