import { describe, expect, it } from "vitest";
import { NOT_WIDE_HINT, UNKNOWN_SIZE_HINT, effectiveLayout, even, isWide, layoutHint, pipGeometry, previewPanels, stackGeometry } from "./layouts";

describe("rounding", () => {
  it("even() gives the nearest even integer, ties up, like the server", () => {
    expect(even(43)).toBe(44);
    expect(even(45)).toBe(46);
    expect(even(405)).toBe(406);
    expect(even(608)).toBe(608);
    expect(even(422)).toBe(422);
  });
});

describe("contract worked examples (1080 x 1920)", () => {
  it("src 1920x1080 stack: top 608, bottom 1312", () => {
    expect(stackGeometry(1080, 1920, 1920, 1080)).toEqual({ topH: 608, bottomH: 1312, fit: { x: 0, y: 0, w: 1080, h: 608 } });
  });
  it("src 1280x720 stack: same ratio, top 608", () => {
    expect(stackGeometry(1080, 1920, 1280, 720)).toMatchObject({ topH: 608, bottomH: 1312 });
  });
  it("src 3840x1080 (ultra wide) stack: clamped up to 576, bottom 1344", () => {
    // the frame is 304 px tall, centred with black above and below
    expect(stackGeometry(1080, 1920, 3840, 1080)).toEqual({ topH: 576, bottomH: 1344, fit: { x: 0, y: 136, w: 1080, h: 304 } });
  });
  it("src 1920x1080 pip: 410 square, margin 44, at (626, 972)", () => {
    expect(pipGeometry(1080, 1920)).toEqual({ x: 626, y: 972, size: 410, margin: 44 });
  });
  it("src 1080x1920 (portrait) stack or pip: falls back to crop", () => {
    expect(effectiveLayout("stack", 1080, 1920)).toBe("crop");
    expect(effectiveLayout("pip", 1080, 1920)).toBe("crop");
    expect(previewPanels("stack", 1080, 1920, 1080, 1920)).toEqual([{ kind: "focus", x: 0, y: 0, w: 1080, h: 1920 }]);
  });
});

describe("stack clamps", () => {
  it("never grows the top panel past 56% of the height", () => {
    // a 1.2:1 source wants 900 px, under the cap of 1075
    expect(stackGeometry(1080, 1920, 1200, 1000).topH).toBe(900);
    // a 4:3 source on a square frame wants 810; the cap is round(0.56 * 1080) = 605 -> even 606
    expect(stackGeometry(1080, 1080, 1440, 1080).topH).toBe(606);
  });
  it("keeps both panels even and filling the frame", () => {
    for (const [sw, sh] of [[1920, 1080], [2560, 1080], [1440, 1080], [1280, 1024]] as const) {
      const g = stackGeometry(1080, 1920, sw, sh);
      expect(g.topH % 2).toBe(0);
      expect(g.topH + g.bottomH).toBe(1920);
    }
  });
});

describe("wide test and hints", () => {
  it("needs a 1.2 ratio", () => {
    expect(isWide(1200, 1000)).toBe(true);
    expect(isWide(1199, 1000)).toBe(false);
    expect(isWide(null, 1080)).toBe(false);
    expect(isWide(0, 0)).toBe(false);
  });
  it("keeps crop and blur_fit as they are on any source", () => {
    expect(effectiveLayout("crop", 1080, 1920)).toBe("crop");
    expect(effectiveLayout("blur_fit", 1080, 1920)).toBe("blur_fit");
  });
  it("treats an unknown size as crop, and says the size is what is missing", () => {
    expect(effectiveLayout("stack", null, null)).toBe("crop");
    expect(previewPanels("pip", 1080, 1920, 1920, null)).toEqual([{ kind: "focus", x: 0, y: 0, w: 1080, h: 1920 }]);
    expect(layoutHint("stack", null, 1080)).toBe(UNKNOWN_SIZE_HINT);
    expect(layoutHint("pip", null, null)).toBe(UNKNOWN_SIZE_HINT);
  });
  it("hints only for stack/pip, and only when the source is narrow", () => {
    expect(layoutHint("stack", 1080, 1920)).toBe(NOT_WIDE_HINT);
    expect(layoutHint("pip", 1000, 1000)).toBe(NOT_WIDE_HINT);
    expect(layoutHint("stack", 1920, 1080)).toBeNull();
    expect(layoutHint("blur_fit", null, null)).toBeNull();
    expect(layoutHint("crop", 1080, 1920)).toBeNull();
  });
});

describe("previewPanels", () => {
  it("crop: one focus panel filling the frame", () => {
    expect(previewPanels("crop", 1080, 1920, 1920, 1080)).toEqual([{ kind: "focus", x: 0, y: 0, w: 1080, h: 1920 }]);
  });
  it("blur_fit: the whole frame over a blur", () => {
    expect(previewPanels("blur_fit", 1080, 1920, 1920, 1080)).toEqual([{ kind: "full", x: 0, y: 0, w: 1080, h: 1920, backdrop: "blur" }]);
  });
  it("stack: whole frame on top, close-up below", () => {
    expect(previewPanels("stack", 1080, 1920, 1920, 1080)).toEqual([
      { kind: "full", x: 0, y: 0, w: 1080, h: 608, backdrop: "black" },
      { kind: "focus", x: 0, y: 608, w: 1080, h: 1312 },
    ]);
  });
  it("pip: blur_fit base and a bordered square window", () => {
    expect(previewPanels("pip", 1080, 1920, 1920, 1080)).toEqual([
      { kind: "full", x: 0, y: 0, w: 1080, h: 1920, backdrop: "blur" },
      { kind: "focus", x: 626, y: 972, w: 410, h: 410, border: 4 },
    ]);
  });
  it("scales to other output sizes (720 x 1280)", () => {
    const [top, bottom] = previewPanels("stack", 720, 1280, 1920, 1080);
    // round(720 * 1080 / 1920) = 405 -> clamp [384, 717] -> even 406
    expect(top!.h).toBe(406);
    expect(bottom).toEqual({ kind: "focus", x: 0, y: 406, w: 720, h: 874 });
  });
});
