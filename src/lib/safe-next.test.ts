import { describe, expect, it } from "vitest";
import { PROVIDER_ERRORS, safeNext } from "./safe-next";

describe("safeNext", () => {
  it("keeps a page on this website", () => {
    expect(safeNext("/projects/abc?tab=clips")).toBe("/projects/abc?tab=clips");
  });

  it.each(["//evil.example/x", "https://evil.example", "http://evil.example/", "/\\evil.example", "javascript:alert(1)", "/ok\r\nSet-Cookie: a=b", "evil.example", "", null, undefined])(
    "refuses %j and falls back to the dashboard",
    (value) => {
      expect(safeNext(value as string | null | undefined)).toBe("/dashboard");
    },
  );

  it("refuses very long values", () => {
    expect(safeNext("/" + "a".repeat(400))).toBe("/dashboard");
  });
});

describe("provider error messages", () => {
  it("cover every code the server can put on /login?error=", () => {
    for (const code of ["access_denied", "bad_state", "invalid_provider_token", "provider_unreachable", "provider_email_unverified", "registration_disabled", "account_disabled", "too_many_attempts", "provider_disabled"]) {
      expect(PROVIDER_ERRORS[code]).toBeTruthy();
    }
  });
});
