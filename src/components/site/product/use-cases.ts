import type { ClipSample } from "../landing/content";

// Who Hilitr is for, and how each of them would set it up. Settings are real options in the app;
// the caption lines on the cards are invented examples, not customer content.

export interface UseCase {
  slug: string;
  label: string;
  title: string[];
  intro: string;
  clips: ClipSample[];
  steps: { href: string; title: string; text: string }[];
  settings: [string, string, string][]; // setting, value, why
}

export const USE_CASE_DATA: UseCase[] = [
  {
    slug: "podcasts",
    label: "Podcasts",
    title: ["A week of clips", "from every episode."],
    intro: "Open the full episode from your computer or paste its YouTube link. Hilitr transcribes the whole conversation, finds the moments that stand on their own, and keeps whoever is talking in the frame.",
    clips: [
      { caption: "We almost shut it down", lit: "shut it down", plate: "red", tc: "00:04:52", score: 8.1 },
      { caption: "Nobody reads the manual", lit: "manual", plate: "ink", tc: "00:31:07", score: 7.9 },
      { caption: "Then the numbers came in", lit: "numbers", plate: "paper", tc: "00:50:03", score: 8.2 },
    ],
    steps: [
      { href: "/clipping", title: "Ask for eight", text: "Ask for eight clips and say what the episode is about. Suggestions are spread across the whole hour, not just the opening." },
      { href: "/reframe", title: "Two people, one frame", text: "In a two-person conversation the crop follows whoever is speaking, with a smooth pan between them." },
      { href: "/captions", title: "Captions people read", text: "Viral style, three words a line, the key word in colour: easy to read with the sound off." },
      { href: "/export", title: "A clip a day", text: "Render the batch, take the drafted captions, and spread the clips across the week in the planner." },
    ],
    settings: [
      ["How many clips", "8 clips", "Enough for a clip a day from one episode"],
      ["Clip length", "Medium, 30 to 45 s", "Room for a question and its answer"],
      ["Caption style", "Viral, 3 words per line", "Readable with the sound off"],
      ["Frame", "9:16, following the speaker", "Two hosts, one vertical frame"],
      ["Make it hit", "Filler words and long pauses", "Conversation has slack; clips shouldn't"],
    ],
  },
  {
    slug: "agencies",
    label: "Agencies",
    title: ["Client footage,", "cut in their brand."],
    intro: "Keep each client's recordings in their own project, cut clips with their colour and logo on every render, and hand over finished MP4s. Clipped on your own machines, client footage never has to be uploaded.",
    clips: [
      { caption: "This is the part that matters", lit: "matters", plate: "cobalt", tc: "00:22:30", score: 8.3 },
      { caption: "Say less, show more", lit: "show more", plate: "ink", tc: "00:11:26", score: 7.8 },
      { caption: "Keep the good part", lit: "good part", plate: "red", tc: "00:17:03", score: 8.0 },
    ],
    steps: [
      { href: "/clipping", title: "One project per client", text: "Group each client's webinars, interviews and keynotes in a project with the client's name on it." },
      { href: "/editing", title: "Their brand, every render", text: "Set the brand kit to the client's highlight colour and logo before a batch, and add intro and outro cards in their colour." },
      { href: "/reframe", title: "Every shape they post", text: "Export the same clip as 9:16, 4:5 and 1:1 for each feed the client publishes to." },
      { href: "/export", title: "Hand over files, not logins", text: "Render on your own machine, collect the MP4s and SRTs, and deliver them your way. Nothing is charged per clip or per client." },
    ],
    settings: [
      ["Brand kit", "Client colour and logo", "Every caption highlight and corner logo on-brand"],
      ["Extras", "Intro and outro cards", "A branded open and close in seconds"],
      ["Render on", "This device", "Client footage stays in the building"],
      ["Frames", "9:16, 4:5 and 1:1", "One clip for every feed"],
      ["Caption style", "Bold or Classic", "Matches most brand guidelines"],
    ],
  },
  {
    slug: "education",
    label: "Education",
    title: ["The teaching moments,", "out of the lecture."],
    intro: "An hour-long lecture usually holds a handful of explanations that stand on their own. Hilitr finds them, keeps the slides in view, and gives you captions students can read anywhere.",
    clips: [
      { caption: "Say it in one sentence", lit: "one", plate: "paper", tc: "00:08:15", score: 6.9 },
      { caption: "That's the whole trick", lit: "whole trick", plate: "cobalt", tc: "00:28:36", score: 7.6 },
      { caption: "Watch what happens next", lit: "next", plate: "ink", tc: "00:02:09", score: 8.8 },
    ],
    steps: [
      { href: "/clipping", title: "Ask for the explanation", text: "Describe the topic you want, like “the part where she explains compound interest”, and it looks for exactly that." },
      { href: "/reframe", title: "Keep the slides", text: "Whole frame keeps the entire landscape picture, slides and all, inside a vertical clip." },
      { href: "/captions", title: "Captions for every room", text: "Classic captions, burned in or as an SRT for your own player, readable in a lecture hall or on a bus." },
      { href: "/editing", title: "Reach another language", text: "Dub a clip into another language in a free local voice. It works best on one clear speaker." },
    ],
    settings: [
      ["Clip length", "Long, 45 to 60 s", "Explanations need room to land"],
      ["Frame", "Whole frame", "Slides stay whole and readable"],
      ["Caption style", "Classic", "Plain text that reads as notes"],
      ["Captions file", "SRT download", "Use them in your own video player"],
      ["Extras", "Dub into another language", "One lecture, more students"],
    ],
  },
  {
    slug: "creators",
    label: "Creators",
    title: ["Your streams,", "recut for the feed."],
    intro: "Paste a YouTube link or drop the recording, keep the file on your own computer if you like, and leave with a stack of clips that open on the good bit.",
    clips: [
      { caption: "I was wrong about this", lit: "wrong", plate: "red", tc: "00:39:58", score: 7.7 },
      { caption: "Fix the hook first", lit: "hook", plate: "ink", tc: "00:35:12", score: 8.4 },
      { caption: "It took ten years", lit: "ten years", plate: "paper", tc: "00:58:50", score: 7.3 },
    ],
    steps: [
      { href: "/clipping", title: "Paste the link", text: "Paste a YouTube or Google Drive link, or keep the video on your computer and clip it in the browser." },
      { href: "/captions", title: "Captions with energy", text: "Pop style turns each word yellow as you say it. Switch emojis on if that's your style." },
      { href: "/editing", title: "Cut the slack", text: "One tidy cut removes ums, repeated words and dead air, and can bleep what your audience shouldn't hear." },
      { href: "/export", title: "Plan the drop", text: "Check the viral meter, take the drafted caption and hooks, and plan each post. You press publish." },
    ],
    settings: [
      ["Where it runs", "Clip on this device", "Your file stays on your computer"],
      ["Caption style", "Pop, emojis on", "Energy on screen"],
      ["Clip length", "Short, 15 to 30 s", "Built for the scroll"],
      ["Make it hit", "Fillers, repeats, pauses", "Pace wins the first three seconds"],
      ["Planner", "One post a day", "Reminders, never auto-posting"],
    ],
  },
];
