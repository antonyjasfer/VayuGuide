import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Modules that read secrets or call the AI provider and must never ship to the browser. */
const SERVER_ONLY = [/@\/lib\/env\b/, /@\/lib\/services\//, /@google\/genai/];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

/** Files reachable from the client bundle: anything marked "use client", plus all hooks. */
const clientFiles = sourceFiles("src").filter((file) => {
  const text = readFileSync(file, "utf8");
  return /^\s*["']use client["']/.test(text) || file.includes(`${join("src", "hooks")}`);
});

describe("server/client boundary", () => {
  it("finds client modules to check", () => {
    expect(clientFiles.length).toBeGreaterThan(5);
  });

  it.each(clientFiles)("%s imports no server-only module", (file) => {
    const imports = readFileSync(file, "utf8").match(/from\s+["'][^"']+["']/g) ?? [];
    for (const spec of imports) {
      for (const pattern of SERVER_ONLY) expect(spec).not.toMatch(pattern);
    }
  });
});
