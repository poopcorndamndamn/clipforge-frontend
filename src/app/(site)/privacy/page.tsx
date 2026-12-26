import type { Metadata } from "next";
import Link from "next/link";
import { COMPANY, CONTACT_EMAIL } from "@/lib/operator";

export const metadata: Metadata = { title: "Privacy Policy" };

// NOTE FOR THE OPERATOR: this page describes what the Hilitr code does (checked against the source on 21 December 2026).
// It is not legal advice and has not been reviewed by a lawyer. Have it reviewed for your country before you rely on it, and
// set NEXT_PUBLIC_COMPANY_NAME (the legal name of whoever runs this site) and NEXT_PUBLIC_CONTACT_EMAIL for the production build.

export default function Privacy() {
  return (
    <article className="mx-auto max-w-3xl px-5 py-16 [&_h2]:mt-10 [&_h2]:text-[20px] [&_h2]:font-semibold [&_h2]:tracking-tight [&_li]:mt-2 [&_p]:mt-3 [&_p]:leading-relaxed [&_p]:text-muted [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:text-muted">
      <h1 className="text-4xl font-semibold tracking-tight">Privacy Policy</h1>
      <p>Last updated: 21 December 2026. This policy explains what personal data {COMPANY} ("we") processes when you use Hilitr, what your browser stores, and the choices you have.</p>

      <h2>What we collect</h2>
      <ul>
        <li><b>Account data:</b> your name, email address and a salted hash of your password. If you sign in with Google or GitHub, we receive the name and email address the provider shares with us, and its confirmation that the address is verified. We do not receive your Google or GitHub password.</li>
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
      <p>The default way to use Hilitr keeps your video on your own computer. Your browser reads it, listens to it and renders the clips itself, using your own processor and graphics card, and saves the finished file to your downloads. In this mode the video and its audio are never uploaded. What reaches our servers is text and numbers: the transcript with the time of each word, silences, clip ranges and edits, and for the speaker-following crop, where faces are in the frame, how open their mouths are, and where there is movement. No pictures of faces are sent or stored.</p>
      <p>To do this your browser downloads model files the first time you use a feature. The face-finding models come from this website. The speech-recognition, picture-understanding and object-detection models come from Hugging Face (huggingface.co and its download hosts), which can see your IP address and which model file you asked for. Your browser keeps these files in its own cache so they are fetched once.</p>
      <p>If you choose to upload a video to the server, or paste a YouTube or Google Drive link that the server downloads, the server stores and processes that video as described above, until you delete it.</p>

      <h2>The Hilitr helper (optional)</h2>
      <p>To import a YouTube link without uploading anything, you can run a small helper program on your own computer. This website then talks to it through your browser, at the local address 127.0.0.1 (port 47831), and the helper downloads the video onto your computer. The video does not pass through our servers. If the helper is not running, a pasted link is downloaded by the server instead.</p>

      <h2>What your browser stores</h2>
      <p>We do not use advertising or analytics cookies. These are the things Hilitr keeps on your device, and why:</p>
      <ul>
        <li><b>A session cookie, plus a short-lived one while you sign in with GitHub.</b> Both are strictly necessary and httpOnly, so scripts on the page cannot read them. The first keeps you signed in. The second lasts about ten minutes and only exists to complete the GitHub sign-in safely.</li>
        <li><b>Local storage (small settings).</b> Your caption looks and your default look, the on-device preferences you choose and the result of the device speed check, a note of each unfinished upload so it can resume (an upload ID with the project, file name, size and date of the file), a note of any video being processed or rendered on this computer (an ID for it and your user ID), so an interrupted one can be reported, and a short-lived message that tells your other open tabs when you sign in or out.</li>
        <li><b>Session storage.</b> A flag that remembers the home page animation has already played in this tab, and, only while you confirm a sensitive action (such as deleting your account or setting a password) by signing in with Google or GitHub again, a one-word note that brings you back to that step. It is removed when you finish or close the tab.</li>
        <li><b>IndexedDB (videos).</b> When the helper downloads a YouTube video on your computer, Hilitr keeps a full copy of that video in your browser's storage, so previews and renders still work after you reload the page. Videos you pick from your own disk are not copied. This copy is removed when you delete that video or its project, and when your session ends in this browser: you sign out, you are signed out from another device, or the session expires. It is removed the next time this browser talks to the server after that, and when you delete your account. You can also clear it yourself in the browser's site settings.</li>
        <li><b>Browser cache (model files).</b> The downloaded model files described above. They contain no personal data and stay until you clear the site's data.</li>
      </ul>
      <p>Anything stored by your browser stays on your device unless you choose to upload it. On a shared computer, sign out when you finish.</p>

      <h2>Sharing</h2>
      <p>We share data only with the services needed to operate Hilitr, or where the law requires:</p>
      <ul>
        <li><b>Hosting, object storage and email delivery</b> used by the operator to run the service, under appropriate confidentiality and security obligations.</li>
        <li><b>Hugging Face</b>, which serves the on-device model files (see above).</li>
        <li><b>Google and GitHub</b>, only if you use them to sign in. When Google sign-in is switched on, the sign-in page loads Google's button from accounts.google.com, so Google receives your IP address and may set its own cookies under its own policy. GitHub sign-in sends you to github.com and back.</li>
      </ul>

      <h2>Retention and deletion</h2>
      <p>Your content and records are kept while your account exists. You can delete a video or a project at any time, which permanently erases its database records and stored files. You can also delete your whole account yourself in Settings: that permanently erases your projects, videos, clips, renders, sign-in and stored files straight away, and removes the copies kept in the browser you delete it from. Other browsers keep theirs until you clear that site's data there. If the operator keeps backups, they age out on the operator's own schedule. Records the law requires us to keep may be retained.</p>

      <h2>Security</h2>
      <p>See our <Link className="text-accent-strong underline underline-offset-2" href="/security">security overview</Link> for the safeguards in place, including access control, private storage, audit logging and encrypted connections.</p>

      <h2>Your rights</h2>
      <p>Depending on where you live, you may have rights to access, correct, export or delete your personal data, to object to or restrict processing, and to complain to a supervisory authority. You can delete your videos, projects and account yourself in Settings; for other requests, write to us and we'll respond within a reasonable time.</p>

      <h2>Who we are and how to reach us</h2>
      <p>
        The service is run by {COMPANY}.{" "}
        {CONTACT_EMAIL ? (
          <>
            Write to <a className="text-accent-strong underline underline-offset-2" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> or use the{" "}
          </>
        ) : (
          <>Use the </>
        )}
        <Link className="text-accent-strong underline underline-offset-2" href="/contact">contact page</Link> for any privacy question or request.
      </p>

      <h2>Changes</h2>
      <p>We will update this page when our practices change and note the date above. Material changes will be communicated in advance.</p>
    </article>
  );
}
