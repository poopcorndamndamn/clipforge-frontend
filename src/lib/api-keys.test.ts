import { describe, expect, it } from "vitest";
import { ApiError } from "./api";
import {
  KEY_NAME_MAX,
  KEY_PLACEHOLDER,
  MAX_ACTIVE_KEYS,
  apiBase,
  apiUrlEnv,
  claudeAddCommand,
  cliExample,
  createErrorMessage,
  curlExample,
  envBash,
  envPowerShell,
  lastUsedLabel,
  maskedKey,
  mcpConfigJson,
  scopeLabel,
  slotsLeft,
  splitKeys,
  validateKeyName,
  type ApiKeyRow,
} from "./api-keys";

const row = (id: string, created: string, revoked: string | null = null): ApiKeyRow => ({
  id,
  name: `key ${id}`,
  scope: "read",
  prefix: "hlt_ab12",
  created_at: created,
  last_used_at: null,
  revoked_at: revoked,
});

describe("validateKeyName", () => {
  it("rejects empty and whitespace-only names", () => {
    expect(validateKeyName("")).not.toBeNull();
    expect(validateKeyName("   ")).not.toBeNull();
  });
  it("accepts a normal name and the maximum length, rejects one over", () => {
    expect(validateKeyName("my laptop")).toBeNull();
    expect(validateKeyName("a".repeat(KEY_NAME_MAX))).toBeNull();
    expect(validateKeyName("a".repeat(KEY_NAME_MAX + 1))).toContain(String(KEY_NAME_MAX));
  });
  it("measures the trimmed name", () => {
    expect(validateKeyName(`  ${"a".repeat(KEY_NAME_MAX)}  `)).toBeNull();
  });
});

describe("splitKeys and slotsLeft", () => {
  const rows = [row("a", "2026-12-01T10:00:00Z"), row("b", "2026-12-03T10:00:00Z"), row("c", "2026-12-02T10:00:00Z", "2026-12-04T00:00:00Z"), row("d", "2026-12-05T10:00:00Z", "2026-12-06T00:00:00Z")];
  it("keeps revoked keys apart and sorts each group newest first", () => {
    const { active, revoked } = splitKeys(rows);
    expect(active.map((k) => k.id)).toEqual(["b", "a"]);
    expect(revoked.map((k) => k.id)).toEqual(["d", "c"]);
  });
  it("does not mutate the input", () => {
    const copy = [...rows];
    splitKeys(rows);
    expect(rows).toEqual(copy);
  });
  it("counts free slots against the limit of ten", () => {
    expect(MAX_ACTIVE_KEYS).toBe(10);
    expect(slotsLeft(0)).toBe(10);
    expect(slotsLeft(7)).toBe(3);
    expect(slotsLeft(10)).toBe(0);
    expect(slotsLeft(14)).toBe(0);
  });
});

describe("labels", () => {
  it("shows Never used when there is no timestamp", () => {
    expect(lastUsedLabel(null)).toBe("Never used");
  });
  it("describes recent and older use", () => {
    const now = Date.parse("2026-12-18T12:00:00Z");
    expect(lastUsedLabel("2026-12-18T11:59:30Z", now)).toBe("Used just now");
    expect(lastUsedLabel("2026-12-18T11:30:00Z", now)).toBe("Used 30 min ago");
    expect(lastUsedLabel("2026-12-18T09:00:00Z", now)).toBe("Used 3 h ago");
    expect(lastUsedLabel("2026-12-16T12:00:00Z", now)).toBe("Used 2 days ago");
    expect(lastUsedLabel("2026-12-17T12:00:00Z", now)).toBe("Used 1 day ago");
    expect(lastUsedLabel("2026-08-01T12:00:00Z", now)).toBe("Used on 2026-08-01");
  });
  it("never shows a negative time when the clock is behind the server", () => {
    const now = Date.parse("2026-12-18T12:00:00Z");
    expect(lastUsedLabel("2026-12-18T12:00:20Z", now)).toBe("Used just now");
  });
  it("masks a key down to its stored prefix and names scopes in words", () => {
    expect(maskedKey("hlt_ab12")).toBe("hlt_ab12…");
    expect(scopeLabel("read")).toBe("Read only");
    expect(scopeLabel("write")).toBe("Read and write");
  });
});

describe("createErrorMessage", () => {
  it("explains the key limit and tells the user how to fix it", () => {
    const msg = createErrorMessage(new ApiError(409, "key_limit", "You can have 10 active API keys. Revoke one first."));
    expect(msg).toContain("10");
    expect(msg.toLowerCase()).toContain("revoke");
  });
  it("passes other server messages through and survives odd errors", () => {
    expect(createErrorMessage(new ApiError(422, "validation_error", "Give the key a name"))).toBe("Give the key a name");
    expect(createErrorMessage(new Error("boom"))).toBe("boom");
    expect(createErrorMessage("nope")).toBe("Could not create the key");
  });
});

describe("setup strings", () => {
  it("builds the Claude Code command with a placeholder by default", () => {
    const cmd = claudeAddCommand();
    expect(cmd).toBe(`claude mcp add hilitr --env HILITR_API_KEY=${KEY_PLACEHOLDER} -- python /full/path/to/tools/hilitr/hilitr_mcp.py`);
    expect(claudeAddCommand("hlt_real")).toContain("HILITR_API_KEY=hlt_real ");
  });
  it("builds valid MCP JSON that matches docs/AGENTS.md", () => {
    const cfg = JSON.parse(mcpConfigJson()) as { mcpServers: { hilitr: { command: string; args: string[]; env: Record<string, string> } } };
    expect(cfg.mcpServers.hilitr.command).toBe("python");
    expect(cfg.mcpServers.hilitr.args).toEqual(["/full/path/to/tools/hilitr/hilitr_mcp.py"]);
    expect(cfg.mcpServers.hilitr.env).toEqual({ HILITR_API_KEY: KEY_PLACEHOLDER });
  });
  it("lists only commands the command line really has", () => {
    const lines = cliExample().split("\n");
    expect(lines.every((l) => l.startsWith("python tools/hilitr/hilitr.py "))).toBe(true);
    const verbs = lines.map((l) => l.split(" ")[2]);
    expect(verbs).toEqual(["login", "projects", "media", "find-moments", "score", "export", "download"]);
    expect(cliExample()).not.toMatch(/revise|publish|post /);
  });
  it("sets the key per shell", () => {
    expect(envBash()).toBe(`export HILITR_API_KEY=${KEY_PLACEHOLDER}`);
    expect(envPowerShell()).toBe(`$env:HILITR_API_KEY = "${KEY_PLACEHOLDER}"`);
  });
  it("builds the API address from the page origin", () => {
    expect(apiBase("https://example.com")).toBe("https://example.com/api");
    expect(apiBase("https://example.com/")).toBe("https://example.com/api");
    expect(apiBase("")).toBe("/api");
    expect(apiUrlEnv("http://localhost:3000")).toBe("HILITR_API_URL=http://localhost:3000/api");
    const curl = curlExample("https://example.com");
    expect(curl).toContain('-H "X-API-Key: $HILITR_API_KEY" https://example.com/api/projects');
    expect(curl).toContain('-H "Authorization: Bearer $HILITR_API_KEY" https://example.com/api/projects');
  });
});
