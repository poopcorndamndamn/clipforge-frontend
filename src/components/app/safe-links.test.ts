import { describe, expect, it } from "vitest";
import { externalHttpsUrl, internalPath } from "./safe-links";

describe("internalPath", () => {
  it("accepts paths on this site, with a query", () => {
    expect(internalPath("/media/abc")).toBe("/media/abc");
    expect(internalPath("/editor/1?tab=captions")).toBe("/editor/1?tab=captions");
  });

  it.each(["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "media/abc", "", "/\t/evil.example", "/\n/evil.example", null, undefined, 42])("rejects %j", (value) => {
    expect(internalPath(value)).toBeNull();
  });
});

describe("externalHttpsUrl", () => {
  it("accepts an https address", () => {
    expect(externalHttpsUrl("https://www.youtube.com/upload")).toBe("https://www.youtube.com/upload");
  });

  it.each(["http://example.com", "javascript:alert(1)", "data:text/html,x", "https://user:pass@example.com/", "/relative", "", "not a url", null, undefined, 7])("rejects %j", (value) => {
    expect(externalHttpsUrl(value)).toBeNull();
  });
});
