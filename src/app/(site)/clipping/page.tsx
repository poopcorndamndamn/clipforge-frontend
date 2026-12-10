import type { Metadata } from "next";
import { CtaBand, Detail, DetailSection, NextChapter, PageHero, Specs } from "@/components/site/product/kit";
import { CHAPTERS } from "@/components/site/product/pages";
import { MomentsVisual, ViralVisual, WishesVisual } from "@/components/site/product/visuals/clipping";

export const metadata: Metadata = {
  title: "AI clipping",
  description: "CLIPFORGE reads a whole recording and ranks the moments worth clipping, each with a reason, a viral-meter estimate and your own instructions.",
};

export default function ClippingPage() {
  return (
    <>
      <PageHero
        chapter="/clipping"
        label="01 · AI clipping"
        title={["Find the forty", "good seconds."]}
        intro="CLIPFORGE reads the whole recording, word by word and shot by shot, and lifts out the moments worth posting. Each one is ranked, and each one says why it was picked."
        visual={<MomentsVisual />}
      />
      <DetailSection title={["Ranked, explained,", "and yours to steer"]} intro="Suggestions are spread across the whole recording, not bunched at the start, and you decide which ones ship.">
        <Detail
          index="01"
          title="Moments with reasons"
          text="A sentence-embedding model finds where topics begin and end, then scores every candidate clip for hook strength, coherence and takeaway value. Each suggestion comes with a plain-English reason, so you can judge it without watching it first."
          points={["Topic boundaries from the transcript, scene changes from the picture", "A reason on every suggestion", "Accept, reject, or cut your own from the player with in and out points"]}
          visual={<MomentsVisual />}
        />
        <Detail
          flip
          index="02"
          title="Ask for the part you want"
          text="Describe your clips in a sentence: what to look for and how they should look. It reads the pictures, not only the words. Menus for style, words per line, colour, animation, emojis, length and count sit beside it, and anything picked there wins."
          points={["Clip length: 15–30 s, 30–45 s or 45–60 s", "3, 5 or 8 clips, or let it decide", "Run it again on the same recording with new instructions"]}
          visual={<WishesVisual />}
        />
        <Detail
          index="03"
          title="A viral meter that shows its working"
          text="Every clip gets an estimate out of ten for Instagram Reels and YouTube Shorts, broken into hook, length, pace and captions, with tips to score higher. It is a read of the clip itself: it can't see your audience or the algorithm, and it says so."
          visual={<ViralVisual />}
        />
      </DetailSection>
      <Specs
        title="AI clipping, in detail"
        items={[
          ["Input", "Uploads up to 60 minutes by default, or a YouTube or Google Drive link"],
          ["Transcript", "Whisper, word-timed, on the server or in your browser"],
          ["Ranking", "Hook, coherence and takeaway, spread across the recording"],
          ["Instructions", "One sentence plus seven menus; menus win"],
          ["Viral meter", "Reels and Shorts estimates with a per-part breakdown"],
          ["Control", "Accept, reject, regenerate, or cut by hand"],
        ]}
        limits={[
          "It won't promise views. The viral meter is an estimate from the clip, not a forecast.",
          "The default ranking model is English. Other languages need a multilingual model configured.",
          "It doesn't send your footage to an outside AI service unless you switch that on.",
        ]}
      />
      <NextChapter href={CHAPTERS[1].href} label={CHAPTERS[1].label} blurb={CHAPTERS[1].blurb} />
      <CtaBand />
    </>
  );
}
