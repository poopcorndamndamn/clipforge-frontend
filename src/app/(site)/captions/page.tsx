import type { Metadata } from "next";
import { CtaBand, Detail, DetailSection, NextChapter, PageHero, Specs } from "@/components/site/product/kit";
import { CHAPTERS } from "@/components/site/product/pages";
import { CaptionEditVisual, CaptionOptionsVisual, CaptionStylerVisual } from "@/components/site/product/visuals/captions";
import { BrandVisual } from "@/components/site/product/visuals/editor";

export const metadata: Metadata = {
  title: "Captions",
  description: "Word-timed captions in five styles, with highlight colours, entrances and emojis, edited line by line and burned in or downloaded as SRT.",
};

export default function CaptionsPage() {
  return (
    <>
      <PageHero
        chapter="/captions"
        label="02 · Captions"
        title={["Every word,", "on the beat."]}
        intro="Captions are timed to each spoken word, so the highlight lands exactly when the word is said. Pick a style, or describe one, and the preview matches the render frame for frame."
        visual={<CaptionStylerVisual />}
      />
      <DetailSection title={["Styled the way", "the feed reads"]} intro="Five styles, ten highlight colours, one to five words a line. Every screen draws captions the same way the renderer does.">
        <Detail
          index="01"
          title="Five styles, built for short-form"
          text="Viral puts two or three words on screen in capitals with one key word in colour. Neon makes that word glow. Pop turns each word yellow as it is spoken. Bold goes big with an orange highlight. Classic is plain white text when the words should simply be read."
          visual={<CaptionStylerVisual />}
        />
        <Detail
          flip
          index="02"
          title="Colour, pace and entrance"
          text="Choose the highlight colour, how many words sit on a line, and whether each line pops in, fades in or just appears. Emojis are on, off or left to CLIPFORGE. Your brand colour can replace the style's highlight on every clip."
          points={["Nine colours plus auto", "1 to 5 words per line", "Pop in, fade in or none"]}
          visual={<CaptionOptionsVisual />}
        />
        <Detail
          index="03"
          title="Edit a line, not a timeline"
          text="Fix a word, nudge a timing, split a long line or merge two short ones, line by line. Edits belong to the clip, so the source transcript stays as it was. Burn the captions into the MP4 or download them as an SRT."
          visual={<CaptionEditVisual />}
        />
        <Detail flip index="04" title="Your colour on every clip" text="Set a brand highlight colour once and it replaces the style's yellow or green on every render. A colour picked for a single clip still wins." visual={<BrandVisual />} />
      </DetailSection>
      <Specs
        title="Captions, in detail"
        items={[
          ["Timing", "Word-level, from the transcript"],
          ["Styles", "Viral, Neon, Pop, Bold, Classic"],
          ["Highlight", "Yellow, green, orange, red, pink, cyan, blue, purple, white, or auto"],
          ["Layout", "1 to 5 words per line"],
          ["Entrance", "Pop in, fade in, or none"],
          ["Output", "Burned into the MP4, or SRT; import SRT or VTT too"],
        ]}
        limits={["Transcription can mishear names and jargon. Fix those words in the line editor.", "Curse words aren't hidden unless you switch on bleeping in the editor."]}
      />
      <NextChapter href={CHAPTERS[2].href} label={CHAPTERS[2].label} blurb={CHAPTERS[2].blurb} />
      <CtaBand />
    </>
  );
}
