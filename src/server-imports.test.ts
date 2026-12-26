import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SRC = path.resolve(__dirname);
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : /\.tsx?$/.test(e.name) && !/\.test\./.test(e.name) ? [path.join(dir, e.name)] : []));
const isClient = (file: string) => /^\s*["']use client["']/.test(readFileSync(file, "utf8"));
const resolve = (spec: string) => ["", ".tsx", ".ts", "/index.tsx", "/index.ts"].map((ext) => path.join(SRC, spec.slice(2)) + ext).find((p) => /\.tsx?$/.test(p) && existsSync(p));

describe("server pages", () => {
  // Next hands a server component a throwing stub for any value exported by a "use client" file: only components may cross.
  it("never import a constant from a client module", () => {
    const offenders: string[] = [];
    for (const file of files(path.join(SRC, "app"))) {
      if (isClient(file)) continue;
      for (const [, names, spec] of readFileSync(file, "utf8").matchAll(/^import\s*\{([^}]+)\}\s*from\s*["'](@\/[^"']+)["']/gm)) {
        const target = resolve(spec!);
        if (!target || !isClient(target)) continue;
        const constants = names!.split(",").map((n) => n.trim().split(/\s+as\s+/)[0]!).filter((n) => /^[A-Z][A-Z0-9_]+$/.test(n));
        for (const name of constants) offenders.push(`${path.relative(SRC, file)} imports ${name} from ${spec}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
