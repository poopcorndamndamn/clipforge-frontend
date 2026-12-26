import { Download, Eye, FileCheck2, Gauge, ShieldCheck, Wifi } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { HelperInstallSteps } from "@/components/app/helper-install";
import { OwnVideoSteps } from "@/components/app/own-video-steps";
import { Button } from "@/components/ui/button";
import { HELPER_DOWNLOAD_URL } from "@/lib/local/helper";

export const metadata: Metadata = {
  title: "Local YouTube helper",
  description: "A free, optional Windows program that downloads YouTube links on your own computer, so they are far less likely to be refused.",
};

const SECTIONS = [
  {
    icon: Gauge,
    title: "Why it exists",
    items: [
      "YouTube refuses video downloads from cloud servers (it answers “Sign in to confirm you're not a bot”) but accepts them from a normal home connection, the same as a person watching or saving a video themselves.",
      "Without the helper, Hilitr's server can still try to download the link for you, but YouTube often refuses it, and a refused import takes a couple of minutes to fail.",
      "With the helper running on your computer, a pasted YouTube link downloads over your own connection instead, so it isn't subject to that block at all.",
    ],
  },
  {
    icon: ShieldCheck,
    title: "This is entirely optional",
    items: [
      "Hilitr works fully without it. Google Drive imports, direct uploads and “On this device” processing are never affected either way.",
      "It only changes how a pasted YouTube link downloads on the computer it runs on — nothing else about your account or projects changes.",
      "You can remove it at any time with its uninstaller; see “Uninstalling” below.",
    ],
  },
  {
    icon: Eye,
    title: "What it actually does on your computer",
    items: [
      "It starts a small program that only listens on your own computer (127.0.0.1), and does nothing until this computer's browser, on this website, asks it to fetch a link.",
      "The video downloads straight from YouTube to your computer. Only the title, length and file size are sent to the server afterward — the same metadata as any file you upload directly. The video itself never passes through our server.",
      "It serves YouTube links pasted in this computer's own browser only. It does not run in the background for anyone else, and it does not need or ask for any account password or server secret.",
      "Its code is plain text inside the download — nothing is hidden or obfuscated.",
    ],
  },
  {
    icon: Wifi,
    title: "Worth knowing before you install",
    items: [
      "Downloads happen one at a time per computer, over that computer's own connection — fine for normal use, just not built for heavy concurrent traffic.",
      "Setup takes a few minutes, longer if something has to be downloaded first.",
      "It needs Python, Node.js and ffmpeg; the installer adds whichever of these you're missing automatically (via winget on Windows).",
      "Windows 10 and 11 only, for now.",
    ],
  },
];

export default function LocalHelperPage() {
  return (
    <div className="mx-auto max-w-4xl px-5 py-16">
      <p className="text-xs font-semibold uppercase tracking-wider text-accent-strong">Optional, free</p>
      <h1 className="mt-3 text-balance text-4xl font-semibold tracking-tight">Make YouTube imports work from your own computer</h1>
      <p className="mt-5 max-w-2xl text-[16px] leading-relaxed text-muted">
        A small program you can choose to run on your Windows PC so that pasting a YouTube link downloads it over your own connection, instead of asking our server to, which YouTube often refuses. The rest of Hilitr works without it.
      </p>
      <div className="mt-10 rounded-2xl border border-border bg-surface p-6 shadow-lift">
        <Button asChild variant="primary" size="lg">
          <a href={HELPER_DOWNLOAD_URL} download>
            <Download className="size-4" />
            Download for Windows
          </a>
        </Button>
        <HelperInstallSteps className="mt-5" />
        <p className="mt-4 text-[13px] leading-relaxed text-muted">
          Windows only. The warning appears because the installer isn't code-signed. The installer copies the helper to a permanent folder in your user profile, so you can delete the zip and the extracted folder afterwards.
        </p>
      </div>
      <div className="mt-8 space-y-6">
        {SECTIONS.map(({ icon: Icon, title, items }) => (
          <section key={title} className="rounded-2xl border border-border bg-surface p-6 shadow-lift">
            <h2 className="flex items-center gap-3 text-[18px] font-semibold tracking-tight">
              <span className="grid size-9 place-items-center rounded-lg border border-border bg-surface-2 text-accent-strong">
                <Icon className="size-[18px]" />
              </span>
              {title}
            </h2>
            <ul className="mt-4 space-y-2.5 text-[14px] leading-relaxed text-muted">
              {items.map((i) => (
                <li key={i} className="flex gap-3">
                  <FileCheck2 className="mt-0.5 size-4 shrink-0 text-success" />
                  <span>{i}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <section id="own-video" className="mt-6 rounded-2xl border border-border bg-surface p-6 shadow-lift">
        <h2 className="text-[18px] font-semibold tracking-tight">No helper needed for your own videos</h2>
        <p className="mt-2 mb-4 text-[14px] leading-relaxed text-muted">If you uploaded the video yourself, you can get the file from YouTube and add it to Hilitr like any other file.</p>
        <OwnVideoSteps />
      </section>
      <section className="mt-6 rounded-2xl border border-border bg-surface-2/40 p-6">
        <h2 className="text-[16px] font-semibold">Uninstalling</h2>
        <p className="mt-2 text-[14px] leading-relaxed text-muted">
          Double-click <code className="rounded bg-surface-2 px-1.5 py-0.5 text-[12px]">Uninstall Hilitr YouTube Helper.cmd</code>. It is in the downloaded zip, and in the helper&apos;s own folder: press Win+R, paste{" "}
          <code className="break-all rounded bg-surface-2 px-1.5 py-0.5 text-[12px]">%LOCALAPPDATA%\Hilitr\youtube-helper</code> and press Enter. It stops the helper, stops it starting with Windows and deletes that folder, including any videos the helper still keeps there.
          Python, Node.js, ffmpeg and yt-dlp stay installed, because other programs may use them. Remove them from Windows Settings if you don&apos;t want them.
        </p>
      </section>
      <div className="mt-10 flex flex-wrap gap-3">
        <Button asChild variant="secondary" size="lg">
          <Link href="/security">Security overview</Link>
        </Button>
        <Button asChild variant="secondary" size="lg">
          <Link href="/contact">Ask a question</Link>
        </Button>
      </div>
    </div>
  );
}
