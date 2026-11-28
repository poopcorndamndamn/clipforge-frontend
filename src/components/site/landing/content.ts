import {
  AudioLines,
  Captions,
  ClipboardCheck,
  Crop,
  Gauge,
  Layers,
  LockKeyhole,
  ScanSearch,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Upload,
  Users,
  type LucideIcon,
} from "lucide-react";

// Every line here describes something the product actually does today. Keep it that way:
// no invented metrics, customers, integrations or certifications.

export const STEPS: { icon: LucideIcon; title: string; text: string; tag: string }[] = [
  { icon: Upload, tag: "Ingest", title: "Upload authorised video", text: "Resumable uploads for files up to 60 minutes. Every upload records who declared ownership, when, and where the footage came from." },
  { icon: ScrollText, tag: "Rights", title: "Register the rights", text: "Ownership or licence terms: holder, territories, permitted uses, derivative rights, expiry, evidence. Processing stays locked until a rights record exists." },
  { icon: AudioLines, tag: "Process", title: "Process the full recording", text: "Speech-to-text across the whole hour, scene detection and topic analysis run in the background and survive restarts." },
  { icon: Sparkles, tag: "Moments", title: "Review AI-ranked moments", text: "Clip candidates are ranked by a language model for topic coherence, hook strength and takeaway value — each with a plain-English reason." },
  { icon: Crop, tag: "Edit", title: "Edit, caption and reframe", text: "Trim on a timeline, edit subtitles line by line, and reframe to vertical, square or landscape with a live preview." },
  { icon: ShieldCheck, tag: "Release", title: "Approve and release", text: "Rights are re-checked at render, approval and every download. A rights manager approves. Revoke a licence and access closes everywhere." },
];

export const FEATURES: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: ShieldCheck, title: "Rights enforced, not just recorded", text: "Scope, territory, expiry, permitted use, derivative rights and clip-length caps are checked by the server on export, approval, download and distribution. Revocation suspends assets and invalidates exports in one transaction." },
  { icon: Gauge, title: "Built for long-form", text: "Chunked, resumable uploads with per-chunk integrity checks. Transcription is checkpointed every ten minutes, so an interrupted hour-long job resumes instead of restarting." },
  { icon: ScanSearch, title: "Moment-finding that explains itself", text: "A local sentence-embedding model finds topic boundaries and scores candidate clips. Suggestions are spread across the recording and each one says why it was chosen." },
  { icon: Captions, title: "Subtitles you can actually edit", text: "Word-timed captions generated for each clip, editable per line (text, timing, split, merge) without touching the source transcript. Burned into the export or downloaded as SRT." },
  { icon: Layers, title: "Real MP4 exports", text: "FFmpeg renders vertical 9:16, 4:5, square and landscape files with title cards and burned-in captions. Progress is the real encoder position, not an animation." },
  { icon: LockKeyhole, title: "Private by design", text: "Your footage is processed on your own infrastructure with open-source tools. Files stay private, downloads are permission- and rights-checked, and every sensitive action is in the audit log." },
  { icon: Users, title: "Roles and approvals", text: "Viewer, editor, rights manager, admin and owner. Optional separation of duties so the person who requests an export can't be the one who approves it." },
  { icon: ClipboardCheck, title: "A history you can show a client", text: "Persistent project history across uploads, processing, edits, exports and approvals, plus delivery records and a downloadable rights certificate with every package." },
];

export const SEGMENTS: [string, string][] = [
  ["Media agencies", "Cut client footage into social clips without losing track of what each client's licence allows."],
  ["Podcast networks", "Turn full episodes into ranked highlight clips with accurate captions in minutes."],
  ["Film distributors", "Repurpose trailers and archive material inside territory, window and clip-length restrictions."],
  ["Educational publishers", "Pull teaching moments from long lectures while keeping educational-use boundaries explicit."],
];

export const FAQ: [string, string][] = [
  ["Does my footage go to an AI service?", "No. Transcription (Whisper), scene detection, topic analysis and rendering all run on the machines you deploy to. An optional external transcription provider exists but is off by default and requires both server credentials and explicit workspace consent."],
  ["How long can a video be?", "Up to 60 minutes by default, with the file-size and duration limits configurable independently per deployment (and lower per workspace)."],
  ["Can it post to TikTok, Instagram or YouTube for me?", "Not today. Those platforms require app approval and per-account authorisation. CLIPFORGE delivers approved MP4s as downloads, ZIP packages with a rights certificate, or signed webhooks to your own tooling. Nothing is ever published automatically."],
  ["What does 'rights-aware' mean in practice?", "Before a clip can be rendered, approved, downloaded or distributed, the server checks it against the licence on the source: is it active and unexpired, does it permit this use in this territory, does it grant derivative rights, is the clip short enough. If a licence is later revoked or expires, dependent exports stop working."],
  ["What languages are supported?", "Transcription uses Whisper, which is multilingual. The default clip-ranking model is English; a multilingual embedding model can be configured for other languages."],
  ["How is it deployed?", "A web app, an API and one or more background workers, backed by PostgreSQL and S3-compatible object storage (or local disk on a single server). Everything runs on CPU; no GPU is required."],
];

export const PIPELINE_TICKER = [
  "Resumable upload ≤ 60 min",
  "Licence & territory",
  "Whisper transcription",
  "Scene detection",
  "AI-ranked moments",
  "Word-timed captions",
  "Reframe 9:16 · 4:5 · 1:1 · 16:9",
  "FFmpeg MP4 export",
  "Rights-checked approval",
  "Signed webhooks & ZIP packages",
];
