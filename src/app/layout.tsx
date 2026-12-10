import type { Metadata, Viewport } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import "@fontsource-variable/inter-tight";
import { Providers } from "@/components/providers";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "CLIPFORGE", template: "%s · CLIPFORGE" },
  description: "Turn long video into short clips: transcripts, AI-ranked moments, captions and MP4 exports.",
};
export const viewport: Viewport = { themeColor: "#0a0a0a", colorScheme: "dark" };

// Runs while the page parses: a later page load in the same tab skips the landing slate and starts the hero at once.
const INTRO_SEEN = `try{if(sessionStorage.getItem("cf-intro")){document.documentElement.dataset.intro="seen"}else{sessionStorage.setItem("cf-intro","1")}}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: INTRO_SEEN }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
