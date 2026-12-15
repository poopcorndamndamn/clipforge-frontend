import type { Metadata } from "next";
import Link from "next/link";
import { COMPANY } from "@/components/site/site-chrome";

export const metadata: Metadata = { title: "Privacy Policy" };

export default function Privacy() {
  return (
    <article className="mx-auto max-w-3xl px-5 py-16 [&_h2]:mt-10 [&_h2]:text-[20px] [&_h2]:font-semibold [&_h2]:tracking-tight [&_li]:mt-2 [&_p]:mt-3 [&_p]:leading-relaxed [&_p]:text-muted [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:text-muted">
      <h1 className="text-4xl font-semibold tracking-tight">Privacy Policy</h1>
      <p>Last updated: 15 December 2026. This policy explains what personal data {COMPANY} ("we") processes when you use Hilitr and the choices you have.</p>

      <h2>What we collect</h2>
      <ul>
        <li><b>Account data:</b> your name, email address and a salted hash of your password.</li>
        <li><b>Content you provide:</b> videos, transcripts, captions, clips, exports you upload or create, and the titles, descriptions and tags you enter.</li>
        <li><b>Activity records:</b> an audit trail of actions (sign-ins, uploads, edits, exports, downloads, deletions) with timestamps and IP addresses, used for security and to give you a history of what happened to your content.</li>
        <li><b>Messages:</b> details you send through the contact form.</li>
        <li><b>Technical logs:</b> request logs (path, status, timing, request ID) used to operate and secure the service.</li>
      </ul>

      <h2>How we use it</h2>
      <p>To provide and secure the service, authenticate you, process your content as you instruct, send transactional email (email confirmation and password reset), respond to enquiries, and meet legal obligations. We do not sell personal data and do not use your content to train models.</p>

      <h2>Where processing happens</h2>
      <p>By default, your video is processed on your own device, as described in the next section. For videos you upload, transcription, analysis and rendering run on the infrastructure where Hilitr is deployed using open-source software, and your content is not sent to third-party AI providers. If you explicitly enable an external transcription provider in your account settings, audio from your projects is sent to that provider for transcription; this is disabled unless both the server is configured for it and you opt in.</p>

      <h2>Working on your own device</h2>
      <p>The default way to use Hilitr keeps your video on your own computer. Your browser reads it, listens to it and renders the clips itself, using your own processor and graphics card, and saves the finished file to your downloads. In this mode the video and its audio are never uploaded. What reaches our servers is text and numbers: the transcript with the time of each word, silences, clip ranges and edits, and for the speaker-following crop, where faces are in the frame, how open their mouths are, and where there is movement. No pictures of faces are sent or stored. To do this your browser downloads speech-recognition and face-model files once from our own servers and from Hugging Face (huggingface.co), which can see your IP address when it does.</p>
      <p>If you choose to upload a video to the server, or paste a YouTube or Google Drive link, the server stores and processes that video as described above, until you delete it.</p>

      <h2>Cookies</h2>
      <p>We use a single strictly necessary, httpOnly session cookie to keep you signed in, and a local-storage entry remembering unfinished uploads. We do not use advertising or analytics cookies.</p>

      <h2>Sharing</h2>
      <p>We share data only with service providers needed to operate the service (for example hosting, object storage and email delivery) under appropriate confidentiality and security obligations, or where the law requires.</p>

      <h2>Retention and deletion</h2>
      <p>Your content and records are kept while your account exists. You can delete a project at any time, which permanently erases its database records and stored files. You can also delete your whole account yourself in Settings: that permanently erases your projects, videos, clips, renders, sign-in and stored files straight away. Backups are overwritten on their normal rotation. We keep minimal security and billing records where legally required.</p>

      <h2>Security</h2>
      <p>See our <Link className="text-accent-strong underline underline-offset-2" href="/security">security overview</Link> for the safeguards in place, including access control, private storage, audit logging and encrypted connections.</p>

      <h2>Your rights</h2>
      <p>Depending on where you live, you may have rights to access, correct, export or delete your personal data, to object to or restrict processing, and to complain to a supervisory authority. You can delete your projects and your account yourself in Settings; for other requests use the contact page and we'll respond within a reasonable time.</p>

      <h2>Changes</h2>
      <p>We will update this page when our practices change and note the date above. Material changes will be communicated in advance.</p>
    </article>
  );
}
