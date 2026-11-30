/**
 * Whisper in word mode returns one chunk per word. The rest of the app works with phrases (a caption line, a ranking unit),
 * so words are grouped into phrases that end at a sentence end, a real pause, or when they get long. Every phrase keeps its
 * words with their own times: the server uses them to cut clips cleanly and to time the animated captions.
 */
import type { WhisperChunk } from "./whisper";

export interface Phrase {
  start: number;
  end: number;
  text: string;
  words: [number, number, string][];
}

const SENTENCE_END = /[.!?…।。！？؟]["'”’)\]]*$/;
const NO_SPACE = /[぀-ヿ㐀-鿿]/; // Japanese and Chinese are written without spaces
const PAUSE_S = 0.7; // a silence this long ends a phrase
const MAX_PHRASE_S = 8;
const MAX_WORDS = 22;

const round = (v: number) => Math.round(v * 1000) / 1000;

function make(words: [number, number, string][]): Phrase {
  const joined = words.map((w) => w[2]).reduce((acc, t) => (acc && !NO_SPACE.test(t) ? `${acc} ${t}` : acc + t), "");
  return { start: words[0]![0], end: words[words.length - 1]![1], text: joined, words };
}

/** True when the chunks are single words (word mode) rather than whole phrases. */
export function looksLikeWords(chunks: WhisperChunk[]): boolean {
  if (chunks.length < 3) return false;
  const avg = chunks.reduce((n, c) => n + c.text.split(/\s+/).filter(Boolean).length, 0) / chunks.length;
  return avg <= 1.5;
}

export function groupWords(chunks: WhisperChunk[]): Phrase[] {
  const out: Phrase[] = [];
  let cur: [number, number, string][] = [];
  const flush = () => {
    if (cur.length) out.push(make(cur));
    cur = [];
  };
  chunks.forEach((c, i) => {
    const text = c.text.trim();
    if (!text) return;
    const end = Math.max(c.end, c.start + 0.05);
    cur.push([round(c.start), round(end), text]);
    const next = chunks[i + 1];
    const gap = next ? next.start - end : Infinity;
    const long = end - cur[0]![0] >= MAX_PHRASE_S || cur.length >= MAX_WORDS;
    if (SENTENCE_END.test(text) || gap >= PAUSE_S || long || !next) flush();
  });
  return out;
}
