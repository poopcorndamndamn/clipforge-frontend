import { describe, expect, it } from "vitest";
import { plainStepDetail, stepEngine } from "./step-detail";

describe("pipeline step messages", () => {
  it("keeps the count and leaves the engine name out", () => {
    expect(plainStepDetail("28 segments via faster-whisper:base")).toBe("28 segments");
    expect(plainStepDetail("28 segments via faster-whisper:base (resumed)")).toBe("28 segments");
    expect(plainStepDetail("7 scene(s) via pyscenedetect")).toBe("7 scene(s)");
    expect(plainStepDetail("4 suggested moment(s) · semantic:bge-small-en-v1.5")).toBe("4 suggested moment(s)");
  });

  it("leaves every other message alone", () => {
    for (const message of ["1280×720 h264", "480p H.264 proxy", "Speech recognition failed. Try again.", "No audio track", ""]) {
      expect(plainStepDetail(message)).toBe(message);
      expect(stepEngine(message)).toBeNull();
    }
  });

  it("gives the engine back for the technical details", () => {
    expect(stepEngine("4 suggested moment(s) · semantic:bge-small-en-v1.5")).toBe("semantic:bge-small-en-v1.5");
    expect(stepEngine("28 segments via faster-whisper:base")).toBe("faster-whisper:base");
    expect(stepEngine(undefined)).toBeNull();
  });
});
