import { describe, expect, it } from "vitest";
import { clamp, dayToIso, formatBytes, formatDuration, formatPercent, humanize, initials, pluralize, relativeTime } from "./utils";

describe("formatters", () => {
  it("formats bytes", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(14_584_629)).toBe("13.9 MB");
  });
  it("formats durations", () => {
    expect(formatDuration(83.2)).toBe("1:23");
    expect(formatDuration(3725)).toBe("1:02:05");
    expect(formatDuration(null)).toBe("–");
    expect(formatDuration(5.55, true)).toBe("0:05.5");
  });
  it("formats percent and plurals", () => {
    expect(formatPercent(0.4567, 1)).toBe("45.7%");
    expect(formatPercent(undefined)).toBe("–");
    expect(pluralize(1, "clip")).toBe("1 clip");
    expect(pluralize(3, "clip")).toBe("3 clips");
    expect(pluralize(2, "party", "parties")).toBe("2 parties");
  });
  it("relative time", () => {
    const now = Date.parse("2026-06-01T12:00:00Z");
    expect(relativeTime("2026-06-01T11:59:50Z", now)).toBe("just now");
    expect(relativeTime("2026-06-01T10:00:00Z", now)).toBe("2 hours ago");
    expect(relativeTime("2026-06-03T12:00:00Z", now)).toBe("in 2 days");
  });
  it("helpers", () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(initials("Maya Okafor")).toBe("MO");
    expect(humanize("social_short_form")).toBe("Social short form");
    expect(dayToIso("2026-06-01", true)).toBe("2026-06-01T23:59:59Z");
  });
});
