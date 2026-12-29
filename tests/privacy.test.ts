import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { describe, it } from "node:test";

const srcDir = path.resolve(__dirname, "..", "..", "src");

function collectTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectTsFiles(full));
    else if (entry.name.endsWith(".ts")) out.push(full);
  }
  return out;
}

const ALLOWED_URLS = [
  "http://127.0.0.1:11434",
  "http://host.docker.internal:11434",
  "https://ollama.com",
  "https://huggingface.co/",
  "https://github.com/ollama/ollama",
  "https://marketplace.visualstudio.com/",
  "github.com/ollama/ollama-vscode",
];

describe("local-only privacy and network audit", () => {
  it("contains zero telemetry imports and zero unexpected outbound URLs in src/", () => {
    const files = collectTsFiles(srcDir);
    assert.ok(files.length >= 10);

    for (const file of files) {
      const text = fs.readFileSync(file, "utf8");
      assert.equal(/posthog|mixpanel|amplitude|sentry|google-analytics|telemetry/i.test(text), false, `Telemetry reference in ${file}`);

      const urls = text.match(/https?:\/\/[^'"`\s)]+/g) ?? [];
      for (const u of urls) {
        const allowed = ALLOWED_URLS.some((prefix) => u.startsWith(prefix));
        assert.ok(allowed, `Unexpected outbound URL "${u}" in ${file}`);
      }
    }
  });

  it("keeps src/core/ 100% free of vscode imports", () => {
    const coreFiles = collectTsFiles(path.join(srcDir, "core"));
    assert.ok(coreFiles.length >= 8);
    for (const file of coreFiles) {
      const text = fs.readFileSync(file, "utf8");
      assert.equal(/from\s+["']vscode["']|require\(["']vscode["']\)/.test(text), false, `vscode import found in ${file}`);
    }
  });
});
