import type { Metadata, Viewport } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import "@fontsource-variable/inter-tight";
import { Providers } from "@/components/providers";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Hilitr", template: "%s · Hilitr" },
  description: "Turn long video into short clips: transcripts, AI-ranked moments, captions and MP4 exports.",
};
export const viewport: Viewport = { themeColor: "#0a0a0a", colorScheme: "dark" };

// Runs while the page parses. Every full load of the home page plays the slate; a full load of any other page marks the
// slate as seen, so coming back to the home page by clicking around the site does not replay it.
const INTRO_SEEN = `try{if(location.pathname!=="/"&&sessionStorage.getItem("cf-intro")){document.documentElement.dataset.intro="seen"}else{sessionStorage.setItem("cf-intro","1")}}catch(e){}`;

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
