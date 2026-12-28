import * as assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizeMachine } from "../src/core/machine";
import { formatSetupReport } from "../src/core/report";

describe("formatSetupReport", () => {
  it("produces an anonymized Markdown report with zero paths or usernames", () => {
    const machine = normalizeMachine({
      os: "macos",
      arch: "arm64",
      totalRamBytes: 16_000_000_000,
      freeDiskBytes: 29_000_000_000,
      explicitUsableMemoryBytes: 10_700_000_000,
      gpu: { vendor: "apple", name: "Apple M2", vramBytes: 16_000_000_000, unifiedMemory: true },
    });

    const md = formatSetupReport({
      extensionVersion: "0.2.0",
      machine,
      ollamaRunning: true,
      ollamaVersion: "0.40.25",
      ollamaExtensionInstalled: true,
      defaultContextTokens: 32768,
      preferFastMode: false,
      installedModels: [
        {
          name: "abliterated-huihui-qwen3.5-9b-32k",
          hasTools: true,
          hasLateSystemBug: false,
          contextLength: 32768,
        },
      ],
      lastCheckSummary: "Passed in 1.2s",
    });

    assert.ok(md.includes("## Abliterated Models Setup Report"));
    assert.ok(md.includes("Extension version: 0.2.0"));
    assert.ok(md.includes("Ollama running: yes (v0.40.25)"));
    assert.ok(md.includes("Ollama.ollama VS Code extension installed: yes"));
    assert.ok(md.includes("abliterated-huihui-qwen3.5-9b-32k: tools=yes, late_system_bug=no, context=32768"));
    assert.equal(md.includes("/Users/"), false);
    assert.equal(md.includes("/home/"), false);
  });
});
