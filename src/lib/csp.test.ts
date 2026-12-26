import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { buildCsp } from "./csp";
import { INTRO_SEEN } from "./intro-seen-script";

describe("buildCsp", () => {
  it("never falls back to 'unsafe-inline' for scripts", () => {
    // The whole point of the nonce/hash approach: an injected <script> tag must never be able to run just because
    // it's inline. If this starts failing, something re-added the blanket allowance.
    const csp = buildCsp("test-nonce");
    const scriptSrc = csp.split("; ").find((d) => d.startsWith("script-src"));
    expect(scriptSrc).toBeDefined();
    expect(scriptSrc).not.toContain("'unsafe-inline'");
  });

  it("leaves the nonce out, not empty, for responses that have none", () => {
    expect(buildCsp()).not.toContain("'nonce-");
  });

  it("carries the given nonce in script-src", () => {
    const csp = buildCsp("abc123");
    expect(csp).toContain("'nonce-abc123'");
  });

  it("allow-lists the intro script by its current, exact content hash", () => {
    // intro-seen-script.ts is inlined by hand in the root layout (see its own comment for why). If that string ever
    // changes, this fails until src/lib/csp.ts's hardcoded hash is updated to match -- otherwise the script would
    // silently stop running in production the moment the CSP blocks it.
    const liveHash = `'sha256-${createHash("sha256").update(INTRO_SEEN, "utf8").digest("base64")}'`;
    const csp = buildCsp("test-nonce");
    expect(csp).toContain(liveHash);
  });
});
