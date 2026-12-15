import type { Metadata } from "next";
import { CtaBand, Detail, DetailSection, NextChapter, PageHero, Specs } from "@/components/site/product/kit";
import { CHAPTERS } from "@/components/site/product/pages";
import { BrandVisual, EditorVisual, ExtrasVisual, MakeItHitVisual } from "@/components/site/product/visuals/editor";

export const metadata: Metadata = {
  title: "Editor",
  description: "Trim on a timeline, tidy the cut, restyle captions and reframe, then add intro cards, music, voice-over, dubbing and B-roll, all in one editor.",
};

export default function EditorPage() {
  return (
    <>
      <PageHero
        chapter="/editing"
        label="04 · Editor"
        title={["Every clip,", "finished here."]}
        intro="One screen for everything between a suggested moment and a clip you'd post: the cut, the captions, the frame, the pace and the extras. Changes save as you go, and the preview is what renders."
        visual={<EditorVisual />}
      />
      <DetailSection title={["Tighten it,", "dress it, ship it"]} intro="The editor keeps the source untouched. Every change lives on the clip, and every change can be undone.">
        <Detail
          index="01"
          title="Trim on a real timeline"
          text="Drag the in and out handles over the waveform and play the cut back in the real player. The player shows the reframed output or the full source frame, so you can see what the crop leaves out."
          points={["In and out handles over the waveform", "Reframed view and source-frame view", "Saved as you go"]}
          visual={<EditorVisual />}
        />
        <Detail
          flip
          index="02"
          title="Make it hit"
          text="Short videos win on pace and the first three seconds. One tidy cut removes filler words, repeated words and long pauses, and can bleep curse words with stars in the captions. Undo it any time."
          visual={<MakeItHitVisual />}
        />
        <Detail
          index="03"
          title="Extras, without another app"
          text="Add intro and outro cards in your brand colour, music made by Hilitr so there is nothing to license (or your own track), a voice-over in a free local voice, a dub into another language, and B-roll cutaways to free CC0 photos that match what is being said."
          points={["Enhance: denoise and sharpen soft footage", "Eye contact: nudges eyes back to the camera", "These two need a video you uploaded to the server"]}
          visual={<ExtrasVisual />}
        />
        <Detail flip index="04" title="A brand kit, set once" text="Your highlight colour on the lit caption word and your logo in the corner you choose, at the size you choose, on every clip you render." visual={<BrandVisual />} />
      </DetailSection>
      <Specs
        title="The editor, in detail"
        items={[
          ["Timeline", "Waveform, in and out handles, real playback"],
          ["Tidy cut", "Fillers, repeats, long pauses, optional bleeps"],
          ["Captions", "Restyle and edit line by line"],
          ["Frame", "9:16, 4:5, 1:1, 16:9; follow or fixed"],
          ["Extras", "Cards, music, voice-over, dub, B-roll, look"],
          ["Brand kit", "Highlight colour and logo on every render"],
        ]}
        limits={[
          "It isn't a full NLE: no multi-track compositing or keyframed effects.",
          "Your own music needs to be yours to use. Hilitr's generated tracks need no licence.",
          "Dubbing works best on one clear speaker.",
        ]}
      />
      <NextChapter href={CHAPTERS[4].href} label={CHAPTERS[4].label} blurb={CHAPTERS[4].blurb} />
      <CtaBand />
    </>
  );
}
