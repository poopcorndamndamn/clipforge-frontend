import { describe, expect, it } from "vitest";
import { assertLegalIdentity, resolveBackendUrl } from "../next.config";

describe("resolveBackendUrl", () => {
  it("accepts an https address in production and drops a trailing slash", () => {
    expect(resolveBackendUrl({ NODE_ENV: "production", BACKEND_URL: "https://api.example.com/" })).toBe("https://api.example.com");
  });

  it("stops a production build without BACKEND_URL", () => {
    expect(() => resolveBackendUrl({ NODE_ENV: "production" })).toThrow(/BACKEND_URL is not set/);
    expect(() => resolveBackendUrl({ NODE_ENV: "production", BACKEND_URL: "  " })).toThrow(/BACKEND_URL is not set/);
  });

  it("stops a production build whose BACKEND_URL is not https", () => {
    expect(() => resolveBackendUrl({ NODE_ENV: "production", BACKEND_URL: "http://api.example.com" })).toThrow(/https/);
    expect(() => resolveBackendUrl({ NODE_ENV: "production", BACKEND_URL: "api.example.com" })).toThrow(/https/);
  });

  it("lets ALLOW_NO_BACKEND=1 build without it, with the local default", () => {
    expect(resolveBackendUrl({ NODE_ENV: "production", ALLOW_NO_BACKEND: "1" })).toBe("http://127.0.0.1:8000");
    expect(resolveBackendUrl({ NODE_ENV: "production", ALLOW_NO_BACKEND: "1", BACKEND_URL: "http://api:8000" })).toBe("http://api:8000");
  });

  it("does not insist outside production", () => {
    expect(resolveBackendUrl({ NODE_ENV: "development" })).toBe("http://127.0.0.1:8000");
    expect(resolveBackendUrl({ NODE_ENV: "test", BACKEND_URL: "http://localhost:9000" })).toBe("http://localhost:9000");
  });

  it("on Vercel both production and preview deploys are strict", () => {
    expect(() => resolveBackendUrl({ NODE_ENV: "production", VERCEL_ENV: "production" })).toThrow(/BACKEND_URL/);
    expect(() => resolveBackendUrl({ NODE_ENV: "production", VERCEL_ENV: "preview" })).toThrow(/BACKEND_URL/);
    expect(resolveBackendUrl({ NODE_ENV: "production", VERCEL_ENV: "development" })).toBe("http://127.0.0.1:8000");
  });
});

describe("assertLegalIdentity", () => {
  const named = { NEXT_PUBLIC_COMPANY_NAME: "Example Ltd", NEXT_PUBLIC_CONTACT_EMAIL: "privacy@example.com" };

  it("passes with both set, or outside a deployed build", () => {
    expect(() => assertLegalIdentity({ NODE_ENV: "production", ...named })).not.toThrow();
    expect(() => assertLegalIdentity({ NODE_ENV: "development" })).not.toThrow();
    expect(() => assertLegalIdentity({ NODE_ENV: "test" })).not.toThrow();
  });

  it("stops a deployed build that does not name the operator or a contact address", () => {
    expect(() => assertLegalIdentity({ NODE_ENV: "production" })).toThrow(/NEXT_PUBLIC_COMPANY_NAME and NEXT_PUBLIC_CONTACT_EMAIL/);
    expect(() => assertLegalIdentity({ NODE_ENV: "production", NEXT_PUBLIC_COMPANY_NAME: "Example Ltd" })).toThrow(/NEXT_PUBLIC_CONTACT_EMAIL/);
    expect(() => assertLegalIdentity({ NODE_ENV: "production", VERCEL_ENV: "preview", ...named, NEXT_PUBLIC_CONTACT_EMAIL: " " })).toThrow(/NEXT_PUBLIC_CONTACT_EMAIL/);
  });

  it("is skipped only by ALLOW_NO_LEGAL_IDENTITY=1, not by ALLOW_NO_BACKEND=1", () => {
    expect(() => assertLegalIdentity({ NODE_ENV: "production", ALLOW_NO_LEGAL_IDENTITY: "1" })).not.toThrow();
    expect(() => assertLegalIdentity({ NODE_ENV: "production", ALLOW_NO_BACKEND: "1" })).toThrow(/NEXT_PUBLIC_COMPANY_NAME/);
  });
});
