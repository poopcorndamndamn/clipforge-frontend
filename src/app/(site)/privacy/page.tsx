import type { Metadata } from "next";
import { COMPANY } from "@/components/site/site-chrome";

export const metadata: Metadata = { title: "Privacy Policy" };

export default function Privacy() {
  return (
    <article className="mx-auto max-w-3xl px-5 py-20 md:py-28 [&_h2]:mt-12 [&_h2]:border-t [&_h2]:border-border [&_h2]:pt-8 [&_h2]:font-display [&_h2]:text-[22px] [&_h2]:font-semibold [&_h2]:tracking-[-0.02em] [&_li]:mt-2 [&_p]:mt-3 [&_p]:leading-relaxed [&_p]:text-muted [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:text-muted">
      <h1 className="font-display text-[clamp(36px,5.2vw,64px)] font-semibold leading-[1] tracking-[-0.04em]">Privacy Policy</h1>
      <p>Last updated: 28 November 2026. This policy explains what personal data {COMPANY} ("we") processes when you use CLIPFORGE and the choices you have.</p>

      <h2>What we collect</h2>
      <ul>
        <li><b>Account data:</b> your name, email address and a salted hash of your password; your role in each workspace.</li>
        <li><b>Content you provide:</b> videos, transcripts, captions, clips, exports, licence records and evidence files you upload, and the provenance notes you enter.</li>
        <li><b>Activity records:</b> an audit trail of actions (uploads, edits, approvals, downloads, invitations, sign-ins) with timestamps and IP addresses, used for security and to give workspace admins accountability.</li>
        <li><b>Messages:</b> details you send through the contact form.</li>
        <li><b>Technical logs:</b> request logs (path, status, timing, request ID) used to operate and secure the service.</li>
      </ul>

      <h2>How we use it</h2>
      <p>To provide and secure the service, authenticate you, process your content as you instruct, send transactional email (confirmation, password reset, invitations, expiry alerts), respond to enquiries, and meet legal obligations. We do not sell personal data and do not use your content to train models.</p>

      <h2>Where processing happens</h2>
      <p>By default, transcription, analysis and rendering run on the infrastructure where CLIPFORGE is deployed using open-source software, and your content is not sent to third-party AI providers. If a workspace administrator explicitly enables an external transcription provider, audio from that workspace is sent to that provider for transcription; this is disabled unless both the server is configured for it and the workspace opts in.</p>

      <h2>Cookies</h2>
      <p>We use a single strictly necessary, httpOnly session cookie to keep you signed in, and a local-storage entry remembering your selected workspace and unfinished uploads. We do not use advertising or analytics cookies.</p>

      <h2>Sharing</h2>
      <p>We share data only with service providers needed to operate the service (for example hosting, object storage and email delivery) under appropriate confidentiality and security obligations, when you instruct us to (such as webhook deliveries you configure), or where the law requires.</p>

      <h2>Retention and deletion</h2>
      <p>Your content and records are kept while your workspace exists. An owner can delete a workspace at any time, which permanently erases its database records and stored files. Backups are overwritten on their normal rotation. We keep minimal security and billing records where legally required.</p>

      <h2>Security</h2>
      <p>See our <a className="text-accent-strong underline underline-offset-2" href="/security">security overview</a> for the safeguards in place, including access control, private storage, audit logging and encrypted connections.</p>

      <h2>Your rights</h2>
      <p>Depending on where you live, you may have rights to access, correct, export or delete your personal data, to object to or restrict processing, and to complain to a supervisory authority. Workspace owners can delete their workspace themselves; for other requests use the contact page and we'll respond within a reasonable time.</p>

      <h2>Changes</h2>
      <p>We will update this page when our practices change and note the date above. Material changes will be communicated in advance.</p>
    </article>
  );
}
