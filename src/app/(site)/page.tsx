import type { Metadata } from "next";
import { Faq, Finale } from "@/components/site/landing/closing";
import { Features } from "@/components/site/landing/features";
import { Formats } from "@/components/site/landing/formats";
import { Hero } from "@/components/site/landing/hero";
import { Marquee, StripeWipe } from "@/components/site/landing/marquee";
import { Pilot } from "@/components/site/landing/pilot";
import { Slate } from "@/components/site/landing/slate";
import { Statement } from "@/components/site/landing/statement";
import { Steps } from "@/components/site/landing/steps";

export const metadata: Metadata = {
  title: "Turn long video into short clips",
  description: "Upload an hour-long recording and CLIPFORGE transcribes it, finds the best moments, lets you edit captions and framing, and exports finished MP4s.",
};

export default function Landing() {
  return (
    <div className="-mt-[72px]">
      <Slate />
      <Hero />
      <Statement />
      <Marquee />
      <StripeWipe />
      <Steps />
      <Formats />
      <Features />
      <Pilot />
      <Faq />
      <Finale />
    </div>
  );
}
