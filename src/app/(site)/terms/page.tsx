import type { Metadata } from "next";
import { COMPANY } from "@/components/site/site-chrome";

export const metadata: Metadata = { title: "Terms of Service" };

export default function Terms() {
  return (
    <article className="mx-auto max-w-3xl px-5 py-20 md:py-28 [&_h2]:mt-12 [&_h2]:border-t [&_h2]:border-border [&_h2]:pt-8 [&_h2]:font-display [&_h2]:text-[22px] [&_h2]:font-semibold [&_h2]:tracking-[-0.02em] [&_li]:mt-2 [&_p]:mt-3 [&_p]:leading-relaxed [&_p]:text-muted [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:text-muted">
      <h1 className="font-display text-[clamp(36px,5.2vw,64px)] font-semibold leading-[1] tracking-[-0.04em]">Terms of Service</h1>
      <p>Last updated: 28 November 2026. These terms govern your use of CLIPFORGE, provided by {COMPANY} ("we", "us").</p>

      <h2>1. Your account and workspace</h2>
      <p>You must provide accurate information and keep your credentials confidential. You are responsible for activity in workspaces you own or administer, including invitations you send and the roles you grant. Tell us promptly if you suspect unauthorised access.</p>

      <h2>2. Content you may upload — and may not</h2>
      <p>CLIPFORGE is for content you own or are authorised to process. By uploading, you declare that you hold, or have been granted, the rights necessary to store, transcribe, analyse, edit and export that content for the purposes you choose. This declaration is recorded with your name and the time of upload.</p>
      <p>You must not upload content that is unlawful, infringes others' rights, depicts the sexual exploitation of minors, or that you are not authorised to process. You must not use the service to scrape, download or redistribute third-party content without permission, to circumvent licence restrictions, or to attack, probe or overload the service.</p>

      <h2>3. Rights features are tools, not legal advice</h2>
      <p>CLIPFORGE records the licence terms you enter and enforces them in software. The accuracy of those terms is your responsibility. The service does not verify the legal validity of any licence, contract or evidence, and nothing in it is legal advice. You remain solely responsible for how you use and distribute exported content.</p>

      <h2>4. Your content and our licence to process it</h2>
      <p>You retain all rights in your content. You grant us a limited licence to host and process it solely to provide the service to you (storage, transcription, analysis, rendering, delivery and support you request). We do not use your content to train models or for any other purpose.</p>

      <h2>5. Availability, limits and changes</h2>
      <p>Usage limits (file size, video length, storage, processing time) apply to each workspace and may be changed by agreement. We may update the service and these terms; material changes will be notified in advance. Pilot and early-access features may change or be withdrawn.</p>

      <h2>6. Suspension and termination</h2>
      <p>We may suspend access that threatens the security or integrity of the service or that breaches these terms. You may delete your workspace at any time; deletion permanently erases its data and stored files. We may retain limited records where law requires.</p>

      <h2>7. Warranties and liability</h2>
      <p>The service is provided "as is" without warranties of any kind to the extent permitted by law. To the extent permitted by law, our aggregate liability arising out of the service is limited to the fees paid by you for the service in the twelve months before the claim, and we are not liable for indirect or consequential loss, including loss arising from content you distribute.</p>

      <h2>8. Governing law and contact</h2>
      <p>These terms are governed by the laws specified in your order form or, absent one, by the laws of the jurisdiction in which {COMPANY} is established. Questions about these terms: use the contact page.</p>
    </article>
  );
}
