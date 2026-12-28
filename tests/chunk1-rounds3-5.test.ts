import * as assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import * as path from "node:path";
import { describe, it } from "node:test";
import { reconcileActiveModel } from "../src/core/active-heal";
import { auditCatalogIntegrity } from "../src/core/catalog-audit";
import { estimateDownloadDuration } from "../src/core/eta-estimate";
import { escapeHtml } from "../src/core/html-escape";
import { normalizeMachine } from "../src/core/machine";
import { checkLoadedMemoryConflict } from "../src/core/memory-conflict";
import { computeOffloadSplit } from "../src/core/offload";
import { PullLock } from "../src/core/pull-lock";
import { detectRemoteEnvironmentHint } from "../src/core/remote-env";
import { loadCatalogFromDir } from "../src/core/schema";
import { predictSpeedTier } from "../src/core/speed-tier";
import { computeManagedStorage } from "../src/core/storage";
import { buildThinkingLevelsSnippet } from "../src/core/thinking-snippet";
import { estimateFileTokenBudget } from "../src/core/token-budget";
import { validateOllamaBaseUrl } from "../src/core/url-guard";
import { OllamaClient, OllamaError } from "../src/ollama";

const repoRoot = path.resolve(__dirname, "..", "..");
const models = loadCatalogFromDir(path.join(repoRoot, "catalog", "models"));
const huihui9b = models.find((m) => m.id === "huihui-qwen3.5-9b-abliterated-q4-k-m")!;

describe("Chunk 1: Rounds 3, 4, and 5 features", () => {
  it("R3-1: validates ollamaBaseUrl schemes and flags non-localhost URLs", () => {
    assert.equal(validateOllamaBaseUrl("http://127.0.0.1:11434/").valid, true);
    assert.equal(validateOllamaBaseUrl("http://127.0.0.1:11434/").isLocalhost, true);
    assert.equal(validateOllamaBaseUrl("http://127.0.0.1:11434/").warning, null);

    const remote = validateOllamaBaseUrl("https://ollama.example.com:11434");
    assert.equal(remote.valid, true);
    assert.equal(remote.isLocalhost, false);
    assert.ok(remote.warning?.includes("non-local host"));

    assert.equal(validateOllamaBaseUrl("file:///etc/passwd").valid, false);
    assert.throws(
      () => new OllamaClient("file:///etc/passwd"),
      (err: unknown) => err instanceof OllamaError
    );
  });

  it("R3-2: computes VRAM vs RAM offload split labels cleanly", () => {
    assert.equal(computeOffloadSplit(7_000_000_000, 7_000_000_000).mode, "full-gpu");
    const hyb = computeOffloadSplit(7_140_739_643, 5_134_897_643);
    assert.equal(hyb.mode, "hybrid");
    assert.equal(hyb.gpuPercent, 72);
    assert.equal(computeOffloadSplit(7_000_000_000, 0).mode, "cpu-only");
  });

  it("R3-3: enforces concurrent multi-GB pull lock", () => {
    const lock = new PullLock();
    assert.equal(lock.acquire("model-a").acquired, true);
    const second = lock.acquire("model-b");
    assert.equal(second.acquired, false);
    assert.equal(second.busyWith, "model-a");
    lock.release("model-a");
    assert.equal(lock.isBusy(), false);
    assert.equal(lock.acquire("model-b").acquired, true);
  });

  it("R3-4: predicts hardware speed tiers accurately", () => {
    const mac = normalizeMachine({
      os: "macos",
      arch: "arm64",
      totalRamBytes: 16e9,
      freeDiskBytes: 50e9,
      gpu: { vendor: "apple", name: "Apple M2", vramBytes: 16e9, unifiedMemory: true },
    });
    assert.equal(predictSpeedTier(mac, 7.6e9).tier, "apple-unified");

    const rtx = normalizeMachine({
      os: "linux",
      arch: "x64",
      totalRamBytes: 32e9,
      freeDiskBytes: 100e9,
      gpu: { vendor: "nvidia", name: "RTX 3060", vramBytes: 12e9, unifiedMemory: false },
    });
    assert.equal(predictSpeedTier(rtx, 7.6e9).tier, "fast-gpu");
    assert.equal(predictSpeedTier(rtx, 14e9).tier, "hybrid");

    const cpu = normalizeMachine({
      os: "linux",
      arch: "x64",
      totalRamBytes: 16e9,
      freeDiskBytes: 100e9,
      gpu: { vendor: "none", name: "CPU", vramBytes: null, unifiedMemory: false },
    });
    assert.equal(predictSpeedTier(cpu, 7.6e9).tier, "slow-cpu");
  });

  it("R3-5: heals stale activeModel if deleted externally", () => {
    const tags = new Set([huihui9b.contextAlias]);
    const healed = reconcileActiveModel("deleted-model-tag", tags, models);
    assert.equal(healed.changed, true);
    assert.equal(healed.nextActiveModel, huihui9b.contextAlias);

    const cleared = reconcileActiveModel("deleted-model-tag", new Set(), models);
    assert.equal(cleared.changed, true);
    assert.equal(cleared.nextActiveModel, null);
  });

  it("R4-1: computes deduplicated extension-managed disk storage", () => {
    const owned = new Set(["a-base", "a-32k"]);
    const summary = computeManagedStorage(owned, [
      { name: "a-base", size: 5_600_000_000, digest: "sha-same" },
      { name: "a-32k", size: 5_600_000_000, digest: "sha-same" },
      { name: "user-other", size: 9_000_000_000, digest: "sha-other" },
    ]);
    assert.equal(summary.modelCount, 2);
    assert.equal(summary.dedupedBytes, 5_600_000_000);
    assert.ok(summary.summary.includes("5.6 GB"));
  });

  it("R4-2: detects loaded-memory conflict when another large model is in /api/ps", () => {
    const mac = normalizeMachine({
      os: "macos",
      arch: "arm64",
      totalRamBytes: 16e9,
      freeDiskBytes: 50e9,
      explicitUsableMemoryBytes: 10.7e9,
      gpu: { vendor: "apple", name: "Apple M2", vramBytes: 16e9, unifiedMemory: true },
    });

    const conflict = checkLoadedMemoryConflict(
      mac,
      [{ name: "other-9b", size: 7.1e9 }],
      huihui9b.contextAlias,
      7.6e9
    );
    assert.equal(conflict.hasConflict, true);
    assert.ok(conflict.message?.includes("Unload idle models first"));
  });

  it("R4-3: estimates realistic pre-click download times", () => {
    const est = estimateDownloadDuration(5_627_045_248, 100);
    assert.equal(est.seconds, 451);
    assert.equal(est.label, "~8 min at 100 Mbps");
  });

  it("R4-4: estimates active editor file token budget", () => {
    assert.equal(estimateFileTokenBudget(4_000, 32768).status, "comfortable");
    assert.equal(estimateFileTokenBudget(80_000, 32768).status, "tight");
    assert.equal(estimateFileTokenBudget(200_000, 32768).status, "too-large");
  });

  it("R4-5: detects SSH/WSL/container remote localhost hints", () => {
    assert.equal(detectRemoteEnvironmentHint(undefined, "http://127.0.0.1:11434").isRemote, false);
    assert.ok(detectRemoteEnvironmentHint("ssh-remote", "http://127.0.0.1:11434").hint?.includes("ssh -L"));
    assert.ok(detectRemoteEnvironmentHint("dev-container", "http://127.0.0.1:11434").hint?.includes("host.docker.internal"));
    assert.ok(detectRemoteEnvironmentHint("wsl", "http://127.0.0.1:11434").hint?.includes("WSL"));
  });

  it("R5-1: audits catalog integrity for zero duplicate sha256, alias, or tag", () => {
    const ok = auditCatalogIntegrity(models);
    assert.equal(ok.ok, true);
    assert.deepEqual(ok.issues, []);

    const dup = auditCatalogIntegrity([models[0], models[0]]);
    assert.equal(dup.ok, false);
    assert.ok(dup.issues.length >= 3);
  });

  it("R5-2: runs scripts/print-matrix.mjs and prints Markdown table for all 15 computers", () => {
    const out = execFileSync(process.execPath, [path.join(repoRoot, "scripts", "print-matrix.mjs")], {
      encoding: "utf8",
    });
    const rows = out.trim().split("\n");
    assert.ok(rows.length >= 17, "Header + separator + 15 computers");
    assert.ok(out.includes("macbook-m2-16gb"));
  });

  it("R5-4: escapes HTML XSS payloads safely", () => {
    const escaped = escapeHtml(`<img src=x onerror="alert('xss')">&`);
    assert.equal(escaped.includes("<"), false);
    assert.equal(escaped.includes(">"), false);
    assert.equal(escaped.includes('"'), false);
    assert.equal(escaped.includes("'"), false);
    assert.ok(escaped.includes("&amp;"));
  });

  it("R5-5: builds valid ollama.thinkingLevels JSON snippet", () => {
    const snippet = buildThinkingLevelsSnippet("abliterated-huihui-qwen3.5-9b-32k", false);
    const parsed = JSON.parse(snippet) as Record<string, Record<string, unknown>>;
    assert.equal(parsed["ollama.thinkingLevels"]["abliterated-huihui-qwen3.5-9b-32k"], false);
  });
});
