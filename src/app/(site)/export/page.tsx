import type { Metadata } from "next";
import { CtaBand, Detail, DetailSection, NextChapter, PageHero, Specs } from "@/components/site/product/kit";
import { USE_CASES } from "@/components/site/product/pages";
import { ExportVisual, PlannerVisual, PostItVisual } from "@/components/site/product/visuals/export";

export const metadata: Metadata = {
  title: "Export & plan",
  description: "Render MP4s on the server or in your browser, get drafted captions and hashtags for each platform, and plan when each clip goes out.",
};

export default function ExportPage() {
  return (
    <>
      <PageHero
        chapter="/export"
        label="05 · Export & plan"
        title={["Out of the edit,", "onto the feed."]}
        intro="Render real MP4s where it suits you, take a drafted caption and hashtags for each platform, and plan the week. You post each clip yourself: nothing is published for you, ever."
        visual={<ExportVisual />}
      />
      <DetailSection title={["Render, write,", "plan the week"]} intro="The last chapter of a clip: from the editor to a file, a caption and a slot in your calendar.">
        <Detail
          index="01"
          title="Render where it suits you"
          text="The server renders with FFmpeg and applies every extra. Or render on this device: the browser encodes the clip itself, so footage you kept on your computer never has to leave it. Either way the progress bar is the encoder's real position."
          points={["9:16 at 1080×1920 or a faster 720×1280", "4:5 at 1080×1350, square, and 16:9", "Download each MP4 the moment it is ready"]}
          visual={<ExportVisual />}
        />
        <Detail
          flip
          index="02"
          title="Post it, with the words ready"
          text="CLIPFORGE writes a caption and hashtags from what the clip actually says, for each platform and within its length, plus a few draft hooks. Copy, tweak and open the app to post."
          visual={<PostItVisual />}
        />
        <Detail
          index="03"
          title="Plan the week"
          text="Put each clip on a day in the post planner. When it's time, CLIPFORGE reminds you and opens the app to post from. Mark it posted once it's out."
          visual={<PlannerVisual />}
        />
      </DetailSection>
      <Specs
        title="Export & plan, in detail"
        items={[
          ["Where", "The server (FFmpeg) or this device (your browser)"],
          ["Files", "MP4 in 9:16, 4:5, 1:1, 16:9; captions burned in or SRT"],
          ["Progress", "The encoder's real position, not an animation"],
          ["Post pack", "Caption, hashtags and hooks per platform"],
          ["Planner", "Planned, time to post, posted"],
          ["Access", "Downloads need a signed-in session"],
        ]}
        limits={[
          "It never posts to TikTok, Instagram or YouTube for you. Those platforms need per-account approval, and the choice to publish stays yours.",
          "Look extras (enhance, eye contact) render on the server only.",
        ]}
      />
      <NextChapter href={USE_CASES[0].href} label={`For ${USE_CASES[0].label.toLowerCase()}`} blurb="See how the five chapters fit a weekly podcast." />
      <CtaBand />
    </>
  );
}
