import type { Metadata } from "next";
import { Faq, Finale } from "@/components/site/landing/closing";
import { Features } from "@/components/site/landing/features";
import { Formats } from "@/components/site/landing/formats";
import { Hero } from "@/components/site/landing/hero";
import { Marquee, StripeWipe } from "@/components/site/landing/marquee";
import { OnDevice } from "@/components/site/landing/on-device";
import { Pilot } from "@/components/site/landing/pilot";
import { Slate } from "@/components/site/landing/slate";
import { Statement } from "@/components/site/landing/statement";
import { Steps } from "@/components/site/landing/steps";

export const metadata: Metadata = {
  title: "Turn long video into short clips",
  description: "Hilitr turns hour-long recordings into captioned short clips on your own GPU and CPU. Your video stays on your computer, and there are no charges.",
};

export default function Landing() {
  return (
    <div className="-mt-[72px]">
      <Slate />
      <Hero />
      <Statement />
      <OnDevice />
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
