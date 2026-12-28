import { describe, expect, it } from "vitest";
import { assetTitle, canonicalYoutubeUrl, detectImportLink, isPlaceholderTitle } from "./import-link";

const DRIVE_ID = "1aBcDeFgHiJkLmNoPqRsTuVwXyZ_0123456";

describe("detectImportLink", () => {
  it.each([
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://youtu.be/dQw4w9WgXcQ?si=abc",
    "youtu.be/dQw4w9WgXcQ",
    "https://m.youtube.com/shorts/dQw4w9WgXcQ",
    "  https://www.youtube.com/embed/dQw4w9WgXcQ  ",
  ])("accepts YouTube video link %s", (text) => {
    expect(detectImportLink(text)?.kind).toBe("youtube");
  });

  it.each([
    `https://drive.google.com/file/d/${DRIVE_ID}/view?usp=sharing`,
    `https://drive.google.com/open?id=${DRIVE_ID}`,
    `https://drive.google.com/uc?export=download&id=${DRIVE_ID}`,
    `https://docs.google.com/file/d/${DRIVE_ID}/edit`,
  ])("accepts Drive file link %s", (text) => {
    expect(detectImportLink(text)?.kind).toBe("drive");
  });

  it.each([
    "",
    "hello world",
    "https://example.com/watch?v=dQw4w9WgXcQ",
    "https://youtube.com.evil.example.com/watch?v=dQw4w9WgXcQ",
    "https://www.youtube.com/",
    "https://www.youtube.com/playlist?list=PL123",
    "https://www.youtube.com/@channel",
    `https://drive.google.com/drive/folders/${DRIVE_ID}`,
    "https://drive.google.com/drive/my-drive",
    "file:///C:/video.mp4",
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ and some words",
  ])("ignores %s", (text) => {
    expect(detectImportLink(text)).toBeNull();
  });
});

describe("canonicalYoutubeUrl", () => {
  const CANON = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";

  it.each([
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PL123&t=42s",
    "https://m.youtube.com/watch?v=dQw4w9WgXcQ&feature=share",
    "https://youtu.be/dQw4w9WgXcQ?si=abc",
    "youtu.be/dQw4w9WgXcQ",
    "https://www.youtube.com/shorts/dQw4w9WgXcQ",
    "https://www.youtube.com/embed/dQw4w9WgXcQ",
    "https://www.youtube.com/live/dQw4w9WgXcQ?feature=share",
    "  https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ  ",
  ])("reduces %s to the plain watch link", (text) => {
    expect(canonicalYoutubeUrl(text)).toBe(CANON);
  });

  it.each([
    "",
    "hello",
    "https://example.com/watch?v=dQw4w9WgXcQ",
    "https://youtube.com.evil.example.com/watch?v=dQw4w9WgXcQ",
    "https://www.youtube.com/watch?v=short",
    "https://www.youtube.com/watch?v=dQw4w9WgXcQextra",
    "https://www.youtube.com/watch?v=dQw4w9Wg/cQ",
    "https://www.youtube.com/playlist?list=PL123",
    "https://youtu.be/",
    "https://drive.google.com/file/d/1aBcDeFgHiJkLmNoPqRsTuVwXyZ_0123456/view",
  ])("refuses %s", (text) => {
    expect(canonicalYoutubeUrl(text)).toBeNull();
  });
});

describe("the name of a link import", () => {
  const failed = (title: string) => ({ title, status: "failed" as const, pipeline_state: { import: { status: "failed" } } });

  it("never says Importing once the import has failed, whether the server renamed it or not", () => {
    expect(assetTitle(failed("Importing from YouTube…"))).toBe("Import from YouTube failed");
    expect(assetTitle(failed("Import from YouTube failed"))).toBe("Import from YouTube failed");
    expect(assetTitle(failed("My interview"))).toBe("My interview");
  });

  it("knows a made-up name from one the person typed", () => {
    expect(isPlaceholderTitle("Importing from Google Drive…")).toBe(true);
    expect(isPlaceholderTitle("Import from YouTube failed")).toBe(true);
    expect(isPlaceholderTitle("My interview")).toBe(false);
  });
});
