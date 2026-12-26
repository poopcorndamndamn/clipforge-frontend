import { describe, expect, it } from "vitest";
import { PROVIDER_ERRORS, safeNext } from "./safe-next";

describe("safeNext", () => {
  it("keeps a page on this website", () => {
    expect(safeNext("/projects/abc?tab=clips")).toBe("/projects/abc?tab=clips");
    expect(safeNext("/clips?x=1#y")).toBe("/clips?x=1#y");
    expect(safeNext("/")).toBe("/");
  });

  it("uses the caller's fallback when given one", () => {
    expect(safeNext("//evil.example", "/home")).toBe("/home");
  });

  it.each([
    "//evil.example/x",
    "//evil.example",
    "https://evil.example",
    "http://evil.example/",
    "/\\evil.example",
    "/\\/evil.example",
    "javascript:alert(1)",
    "/ok\r\nSet-Cookie: a=b",
    "evil.example",
    "",
    "/\t/evil.example",
    "/\n/evil.example",
    "/\r/evil.example",
    "/\u0000/evil.example",
    "/\u001f/evil.example",
    "/\u007f/evil.example",
    "/ /evil.example",
    "/.//evil.com",
    "/a/..//evil.com",
    "/%2e%2e//evil.com",
    "/%2E/%2e//evil.com",
    "/././/evil.com",
    "\t//evil.example",
    " /dashboard",
    "/dash board",
    null,
    undefined,
    42,
    {},
    ["/ok"],
  ])("refuses %j and falls back to the dashboard", (value) => {
    expect(safeNext(value)).toBe("/dashboard");
  });

  it.each(["/%09/evil.example", "/%0a/evil.example", "/%0D/evil.example", "/%00/x", "/%2f/evil.example", "/%2F/evil.example", "/%5cevil.example", "/a%5Cb", "/.%2f/evil.com", "/%2e%2e%2f%2fevil", "/a/..%2f/evil.com"])(
    "refuses the percent-encoded form %j",
    (value) => {
      expect(safeNext(value)).toBe("/dashboard");
    },
  );

  it("keeps ordinary percent-encoding", () => {
    expect(safeNext("/clips/a%20b?q=%C3%A9")).toBe("/clips/a%20b?q=%C3%A9");
  });

  it("refuses very long values", () => {
    expect(safeNext("/" + "a".repeat(400))).toBe("/dashboard");
  });

  it("never resolves to another origin for any generated input", () => {
    const pieces = ["/", "\t", "\n", " ", "\\", "a", "%09", ".", ":", "@", "evil.example", "//", "\u0000", "?", "#"];
    const out = new Set<string>();
    for (const a of pieces) {
      for (const b of pieces) {
        for (const c of pieces) {
          out.add(`/${a}${b}${c}evil.example`);
          out.add(`${a}${b}${c}`);
        }
      }
    }
    for (const candidate of out) {
      const result = safeNext(candidate, "/safe");
      const resolved = new URL(result, "https://site.example");
      expect(resolved.origin, JSON.stringify(candidate)).toBe("https://site.example");
    }
  });
});

describe("provider error messages", () => {
  it("cover every code the server can put on /login?error=", () => {
    for (const code of ["access_denied", "bad_state", "invalid_provider_token", "provider_unreachable", "provider_email_unverified", "registration_disabled", "account_disabled", "too_many_attempts", "provider_disabled"]) {
      expect(PROVIDER_ERRORS[code]).toBeTruthy();
    }
  });
});
