// Every product claim on the landing page lives here, so it can be checked against what Hilitr actually does.
// The caption lines on the clip cards are invented example quotes from imaginary recordings, not customer content.

export type Plate = "red" | "ink" | "paper" | "cobalt";

export interface ClipSample {
  caption: string;
  lit: string; // the word(s) of the caption that get the highlight, as short-form captions do
  plate: Plate;
  tc: string; // where in the source recording the moment starts
  score: number; // example viral-meter reading, shown as an estimate
}

export const CLIPS: ClipSample[] = [
  { caption: "The first three seconds decide everything", lit: "three seconds", plate: "red", tc: "00:12:44", score: 8.6 },
  { caption: "Nobody reads the manual", lit: "manual", plate: "ink", tc: "00:31:07", score: 7.9 },
  { caption: "We almost shut it down", lit: "shut it down", plate: "paper", tc: "00:04:52", score: 8.1 },
  { caption: "Stop editing for an hour", lit: "an hour", plate: "cobalt", tc: "00:47:19", score: 7.4 },
  { caption: "This is the part that matters", lit: "matters", plate: "ink", tc: "00:22:30", score: 8.3 },
  { caption: "I was wrong about this", lit: "wrong", plate: "red", tc: "00:39:58", score: 7.7 },
  { caption: "Say it in one sentence", lit: "one", plate: "paper", tc: "00:08:15", score: 6.9 },
  { caption: "The room went quiet", lit: "quiet", plate: "ink", tc: "00:53:41", score: 7.2 },
  { caption: "Keep the good part", lit: "good part", plate: "cobalt", tc: "00:17:03", score: 8.0 },
  { caption: "That's the whole trick", lit: "whole trick", plate: "red", tc: "00:28:36", score: 7.6 },
  { caption: "Fix the hook first", lit: "hook", plate: "ink", tc: "00:35:12", score: 8.4 },
  { caption: "Don't bury the lead", lit: "lead", plate: "paper", tc: "00:44:27", score: 7.1 },
  { caption: "Watch what happens next", lit: "next", plate: "red", tc: "00:02:09", score: 8.8 },
  { caption: "It took ten years", lit: "ten years", plate: "ink", tc: "00:58:50", score: 7.3 },
  { caption: "Say less, show more", lit: "show more", plate: "cobalt", tc: "00:11:26", score: 7.8 },
  { caption: "Then the numbers came in", lit: "numbers", plate: "paper", tc: "00:50:03", score: 8.2 },
];

export const HERO_WORDS = ["hook.", "travel.", "stick.", "ship."];

// The pipeline, in the order the product runs it.
export const STEPS = [
  {
    title: "Open the recording",
    short: "Open",
    text: "Choose a file on your computer. Hilitr reads it where it is, at any length, so there is no upload to wait for. You can paste a YouTube or Google Drive link too.",
  },
  {
    title: "Transcribe every word",
    short: "Transcribe",
    text: "Whisper writes a word-timed transcript of the whole recording, using your graphics card and your processor together. The audio never leaves the machine.",
  },
  {
    title: "Review the ranked moments",
    short: "Moments",
    text: "Candidate clips are ranked for hook, coherence and takeaway, each with a plain-English reason and a viral-meter estimate. Ask for a part in your own words and it looks again.",
  },
  {
    title: "Edit, caption and reframe",
    short: "Edit",
    text: "Trim on a timeline, restyle word-timed captions, and reframe to vertical. The crop follows whoever is speaking, and follows the action when nobody is.",
  },
  {
    title: "Export the MP4",
    short: "Export",
    text: "Your own computer renders the clip and saves it to your downloads. The progress bar is the real encoder position, and nothing is stamped on your video.",
  },
];

export const FORMATS = [
  { ratio: "9:16", name: "Vertical", w: 9, h: 16, text: "Shorts, Reels and TikTok-style feeds. 1080×1920, or a faster 720×1280." },
  { ratio: "4:5", name: "Portrait", w: 4, h: 5, text: "Feed posts at 1080×1350." },
  { ratio: "1:1", name: "Square", w: 1, h: 1, text: "Works anywhere a feed does." },
  { ratio: "16:9", name: "Landscape", w: 16, h: 9, text: "Keep the original frame for YouTube and the web." },
];

export const FEATURES = [
  {
    word: "Moments",
    href: "/clipping",
    title: "Moment-finding that explains itself",
    text: "A sentence-embedding model finds topic boundaries and scores every candidate for hook strength, coherence and takeaway. Each suggestion says why it was picked.",
    specs: ["Ranked with reasons", "Ask for a part", "Viral-meter estimate"],
  },
  {
    word: "Captions",
    href: "/captions",
    title: "Captions timed to the word",
    text: "Word-timed subtitles for every clip, editable line by line: text, timing, split and merge. Pick a style, a highlight colour and an entrance; burn them in or download an SRT.",
    specs: ["Word-level timing", "Styles and highlights", "SRT download"],
  },
  {
    word: "Reframe",
    href: "/reframe",
    title: "A crop that follows the speaker",
    text: "Reframe any clip to 9:16, 4:5, 1:1 or 16:9. Face tracking keeps the speaker in frame, and when nobody is talking the crop follows the action instead.",
    specs: ["Speaker-following", "Action-following", "Blur-fit option"],
  },
  {
    word: "Polish",
    href: "/editing",
    title: "Hooks and post copy, drafted",
    text: "Tidy the cut, then get draft hooks and a caption per platform within its length limit. Add music, a voice-over or another language from the extras panel.",
    specs: ["Tidy cut", "Per-platform captions", "Brand kit"],
  },
  {
    word: "Export",
    href: "/export",
    title: "Real MP4s, on your terms",
    text: "Your own machine renders the clip and saves it to your downloads, with no watermark. Plan when each one goes out; you post it yourself, nothing is published for you.",
    specs: ["Rendered on your device", "No watermark", "Post planner"],
  },
];

export const FACTS = [
  { value: "0", unit: "uploads", label: "Clip on your device and the video never leaves it", plate: "ink" as Plate },
  { value: "0", unit: "charges", label: "No card, no credits, no watermark", plate: "red" as Plate },
  { value: "0", unit: "auto-posts", label: "Nothing is ever published without you", plate: "paper" as Plate },
];

export const SEGMENTS = ["Podcast networks", "Media agencies", "Educators and publishers", "Solo creators"];

export const FAQ: [string, string][] = [
  [
    "Is it really free?",
    "Yes. There are no charges, and no card, credits or minutes to buy. The expensive part of clipping is the computing, and that runs on your own machine.",
  ],
  [
    "Does my video leave my computer?",
    "Not when you clip on your device, which is the default. Your browser reads the file, listens to it and renders the clips. Our server receives the transcript as text, the timings, your edits, and where faces and movement are in the frame as numbers, so it can rank the moments and save your clips. It never receives the video or its audio.",
  ],
  [
    "Does my footage go to an AI service?",
    "No. The models that listen to your video and look at it run in your browser. The one that ranks the moments runs on our own server and only sees the transcript. An optional external transcription provider exists for videos you upload to the server, but it is off by default and needs your consent in account settings.",
  ],
  [
    "How long can a video be?",
    "Any length when you clip on your device. A single clip can be up to 15 minutes. If you upload a video to the server instead, the limit is 60 minutes by default.",
  ],
  [
    "Can it post to TikTok, Instagram or YouTube for me?",
    "Not today. Those platforms need app approval and per-account authorisation. Hilitr gives you finished MP4s, SRT captions and drafted post copy, and the planner reminds you when to post. Nothing is ever published automatically.",
  ],
  [
    "Can I change the clips the AI picks?",
    "Yes. Accept or reject any suggestion, describe the part you want in your own words, trim on the timeline, edit every caption line, or cut your own clip from the player with in and out points.",
  ],
  [
    "What languages are supported?",
    "Transcription uses Whisper, which is multilingual. The default clip-ranking model is English; a multilingual embedding model can be configured for other languages.",
  ],
  [
    "Do I need a powerful computer?",
    "No, but a faster one finishes sooner. You need an up-to-date Chrome or Edge. Without a suitable graphics card the processor does the work. The first time, your browser downloads the speech model (about 40 MB for the fast one), and the tab has to stay open while it works.",
  ],
];
