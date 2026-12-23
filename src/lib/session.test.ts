import { describe, expect, it } from "vitest";
import { ApiError } from "./api";
import { sessionView } from "./session";

describe("sessionView", () => {
  it("shows the app while the user is cached, even when a re-check on window focus failed", () => {
    expect(sessionView({ hasData: true, isError: true, error: new ApiError(503, "unavailable", "later") })).toBe("app");
    expect(sessionView({ hasData: true, isError: true, error: new ApiError(0, "network_error", "offline") })).toBe("app");
    expect(sessionView({ hasData: true, isError: true, error: new ApiError(401, "unauthorized", "no") })).toBe("app"); // the 401 handlers redirect
    expect(sessionView({ hasData: true, isError: false, error: null })).toBe("app");
  });

  it("shows the can't-reach screen only when the first load failed", () => {
    expect(sessionView({ hasData: false, isError: true, error: new ApiError(503, "unavailable", "later") })).toBe("unreachable");
    expect(sessionView({ hasData: false, isError: true, error: new Error("boom") })).toBe("unreachable");
  });

  it("waits (no error screen) while loading or while a 401 is being redirected", () => {
    expect(sessionView({ hasData: false, isError: false, error: null })).toBe("loading");
    expect(sessionView({ hasData: false, isError: true, error: new ApiError(401, "unauthorized", "no") })).toBe("loading");
  });
});
