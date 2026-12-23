import type { Metadata } from "next";
import Link from "next/link";
import { COMPANY } from "@/components/site/site-chrome";

export const metadata: Metadata = { title: "Terms of Service" };

// NOTE FOR THE OPERATOR: these terms describe how the self-serve Hilitr product works today. They are not legal advice and have
// not been reviewed by a lawyer. Have them reviewed for your country before you rely on them, in particular section 8 (liability)
// and section 9 (governing law), which depend on who the operator is and where it is established.

export default function Terms() {
  return (
    <article className="mx-auto max-w-3xl px-5 py-16 [&_h2]:mt-10 [&_h2]:text-[20px] [&_h2]:font-semibold [&_h2]:tracking-tight [&_li]:mt-2 [&_p]:mt-3 [&_p]:leading-relaxed [&_p]:text-muted [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:text-muted">
      <h1 className="text-4xl font-semibold tracking-tight">Terms of Service</h1>
      <p>Last updated: 21 December 2026. These terms govern your use of Hilitr, provided by {COMPANY} ("we", "us").</p>

      <h2>1. Your account</h2>
      <p>You must provide accurate information and keep your credentials confidential. You are responsible for activity under your account. Tell us promptly if you suspect unauthorised access.</p>

      <h2>2. Content you may upload or import, and may not</h2>
      <p>Hilitr is for content you own or are authorised to process. By uploading or importing a video, you declare that you hold, or have been granted, the rights necessary to store, transcribe, analyse, edit and export that content for the purposes you choose.</p>
      <p>You must not upload or import content that is unlawful, infringes others' rights, depicts the sexual exploitation of minors, or that you are not authorised to process. You must not use the service to scrape, download or redistribute third-party content without permission, to circumvent restrictions placed on it, or to attack, probe or overload the service.</p>

      <h2>3. Not legal advice</h2>
      <p>Hilitr does not check whether you are entitled to use the footage you add, and nothing in the service is legal advice. You remain solely responsible for how you use and distribute exported content.</p>

      <h2>4. Working on your own device</h2>
      <p>By default Hilitr analyses and renders your video inside your own browser, using your computer's processor and graphics card. You are responsible for your device and browser. Heavy work can be slow or can fail on a computer with little memory, and a video kept only in the browser's storage can be lost if you clear the site's data or the browser removes it. Keep your original files. The optional helper program runs on your own computer under your control and your responsibility, and you must use it only for videos you have the right to download. Read more in the <Link className="text-accent-strong underline underline-offset-2" href="/privacy">Privacy Policy</Link>.</p>

      <h2>5. Your content and our licence to process it</h2>
      <p>You retain all rights in your content. You grant us a limited licence to host and process what you upload or send to the server, solely to provide the service to you (storage, transcription, analysis, rendering, delivery and support you request). We do not use your content to train models or for any other purpose.</p>

      <h2>6. Availability, limits and changes</h2>
      <p>Hilitr is currently offered without charge. Usage limits (file size, video length, storage, processing time) apply to each account and may change. We may update, limit or withdraw features and update these terms; material changes will be announced in advance.</p>

      <h2>7. Suspension and termination</h2>
      <p>We may suspend access that threatens the security or integrity of the service or that breaches these terms. You may delete your videos and projects at any time, or delete your account yourself in Settings; deletion permanently erases the associated data and stored files and the copies kept in the browser you delete from. Copies kept by other browsers stay there until you clear that site's data. We may retain limited records where law requires.</p>

      <h2>8. Warranties and liability</h2>
      <p>The service is provided "as is" without warranties of any kind to the extent permitted by law. To the extent permitted by law, our aggregate liability arising out of the service is limited to the fees you paid in the twelve months before the claim (none, while the service is free), and we are not liable for indirect or consequential loss, including loss arising from content you distribute or from a video lost on your own device.</p>

      <h2>9. Governing law and contact</h2>
      <p>These terms are governed by the laws of the jurisdiction in which {COMPANY} is established. Questions about these terms: use the <Link className="text-accent-strong underline underline-offset-2" href="/contact">contact page</Link>.</p>
    </article>
  );
}
