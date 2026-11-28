import type { Metadata } from "next";
import { StickyDropBar } from "@/components/site/landing/drop-bar";
import { Hero } from "@/components/site/landing/hero";
import { RightsGate } from "@/components/site/landing/rights-gate";
import { Faq, FeatureIndex, FinalCta, Pilot, Segments, SourceMarquee } from "@/components/site/landing/sections";
import { Steps } from "@/components/site/landing/steps";

export const metadata: Metadata = {
  title: "Rights-aware video repurposing",
  description:
    "Turn hour-long, authorised video into short-form clips with AI moment-finding, subtitle editing and FFmpeg exports, with licence scope, territory and expiry enforced before anything is released.",
};

// One story: the hour goes in and the product stage shows what happens to it (hero) → what goes in and
// comes out → the process as a short film → the rights gate → capabilities → who it is for → the pilot →
// questions → the final call. A persistent drop bar follows the reader between the two calls to action.
export default function Landing() {
  return (
    <>
      <Hero />
      <SourceMarquee />
      <Steps />
      <RightsGate />
      <FeatureIndex />
      <Segments />
      <Pilot />
      <Faq />
      <FinalCta />
      <StickyDropBar watch="hero-drop" until="final-cta" />
    </>
  );
}
