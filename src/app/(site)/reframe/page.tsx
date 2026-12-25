import type { Metadata } from "next";
import { CtaBand, Detail, DetailSection, NextChapter, PageHero, Specs } from "@/components/site/product/kit";
import { CHAPTERS } from "@/components/site/product/pages";
import { ModesVisual, RatiosVisual, ReframeVisual } from "@/components/site/product/visuals/reframe";

export const metadata: Metadata = {
  title: "Reframe",
  description: "Reframe landscape video to 9:16, 4:5, 1:1 or 16:9 with a crop that follows whoever is speaking, and the action when nobody is.",
};

export default function ReframePage() {
  return (
    <>
      <PageHero
        chapter="/reframe"
        label="03 · Reframe"
        title={["Keep the speaker", "in the frame."]}
        intro="Landscape recordings become vertical clips with a crop that knows who is talking. Lip movement is matched to the voice, and the frame pans to whoever has the floor."
        visual={<ReframeVisual />}
      />
      <DetailSection title={["One source,", "every shape"]} intro="Preview the crop live over the source frame, then let it follow or set it yourself.">
        <Detail
          index="01"
          title="Follows the speaker"
          text="Faces on screen are matched to the voice, so in a two-person conversation the crop moves to whoever is speaking, with a smooth pan instead of a jump cut."
          points={["Lip movement matched to the voice", "Smooth pans between speakers", "Drag the crop yourself and it stops following"]}
          visual={<ReframeVisual />}
        />
        <Detail
          flip
          index="02"
          title="Follows the action when nobody speaks"
          text="When nobody is talking on screen, the crop follows the main action instead: whatever stands out and moves. When nothing stands out, it holds a steady centre crop and tells you so."
          visual={<RatiosVisual />}
        />
        <Detail
          index="03"
          title="Four layouts for one recording"
          text="Fill crops to the speaker. Whole frame keeps the entire landscape picture over a soft, blurred copy of itself. Stacked puts the whole shot on top and a close-up of the speaker below, and Picture in picture adds that close-up as a small window. The last two need a wide source."
          visual={<ModesVisual />}
        />
      </DetailSection>
      <Specs
        title="Reframe, in detail"
        items={[
          ["Shapes", "9:16, 4:5, 1:1 and 16:9"],
          ["Follow", "The speaker, matched by lip movement and voice"],
          ["No speaker", "The main action, or a steady centre"],
          ["Layouts", "Fill, Whole frame, Stacked, Picture in picture"],
          ["Manual", "Drag the crop or use the sliders at any time"],
          ["Preview", "Live, over the reframed output or the source frame"],
        ]}
        limits={["It crops from the video's true shape, so a pre-resized file never comes out stretched.", "It can't invent picture outside the frame. For very wide shots, use Whole frame."]}
      />
      <NextChapter href={CHAPTERS[3].href} label={CHAPTERS[3].label} blurb={CHAPTERS[3].blurb} />
      <CtaBand />
    </>
  );
}
