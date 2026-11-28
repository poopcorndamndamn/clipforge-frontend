import type { Metadata } from "next";
import { Hero } from "@/components/site/landing/hero";
import { RightsGate } from "@/components/site/landing/rights-gate";
import { Faq, FeatureIndex, FinalCta, Pilot, PipelineTicker, Segments } from "@/components/site/landing/sections";
import { Steps } from "@/components/site/landing/steps";

export const metadata: Metadata = {
  title: "Rights-aware video repurposing",
  description:
    "Turn hour-long, authorised video into short-form clips with AI moment-finding, subtitle editing and FFmpeg exports — with licence scope, territory and expiry enforced before anything is released.",
};

// Section order tells one story: the cut (hero) → the pipeline → the rights gate → capabilities →
// who it is for → how to start (pilot) → questions → the final call to action.
export default function Landing() {
  return (
    <>
      <Hero />
      <PipelineTicker />
      <Steps />
      <RightsGate />
      <FeatureIndex />
      <Segments />
      <Pilot />
      <Faq />
      <FinalCta />
    </>
  );
}
