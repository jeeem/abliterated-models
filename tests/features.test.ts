import * as assert from "node:assert/strict";
import * as path from "node:path";
import { describe, it } from "node:test";
import { resolveSafeAlias } from "../src/core/alias";
import { evaluateFit, pickBestContextForModel } from "../src/core/fit";
import { applyHardwareOverride, normalizeMachine } from "../src/core/machine";
import { pickModels } from "../src/core/pick";
import { PullProgressTracker } from "../src/core/progress";
import { getRecoveryHint } from "../src/core/recovery";
import { loadCatalogFromDir } from "../src/core/schema";

const repoRoot = path.resolve(__dirname, "..", "..");
const models = loadCatalogFromDir(path.join(repoRoot, "catalog", "models"));
const huihui9b = models.find((m) => m.id === "huihui-qwen3.5-9b-abliterated-q4-k-m")!;

describe("v0.2 core features", () => {
  it("supports 8K / 16K / 32K context scaling and Auto downgrade", () => {
    const tightMachine = normalizeMachine({
      os: "windows",
      arch: "x64",
      totalRamBytes: 10_000_000_000, // 7.5 GB usable: fits 16K (7.14 GB + 0.5 = 7.64 fails 32K, passes 16K/8K)
      freeDiskBytes: 50_000_000_000,
      gpu: { vendor: "none", name: "CPU", vramBytes: null, unifiedMemory: false },
    });

    assert.equal(evaluateFit(tightMachine, huihui9b, 32768).rating, "chat-only");
    assert.equal(evaluateFit(tightMachine, huihui9b, 16384).rating, "works-for-coding");
    assert.equal(evaluateFit(tightMachine, huihui9b, 8192).rating, "works-for-coding");
    assert.equal(pickBestContextForModel(tightMachine, huihui9b), 16384);

    const autoPick = pickModels(tightMachine, models, "auto");
    assert.equal(autoPick.recommended?.model.id, huihui9b.id);
    assert.equal(autoPick.recommended?.targetContext, 16384);
  });

  it("applies hardware override ('What if' simulator) cleanly", () => {
    const bigMachine = normalizeMachine({
      os: "linux",
      arch: "x64",
      totalRamBytes: 32_000_000_000,
      freeDiskBytes: 100_000_000_000,
      gpu: { vendor: "none", name: "CPU", vramBytes: null, unifiedMemory: false },
    });

    const simulated = applyHardwareOverride(bigMachine, { usableMemoryGb: 5, freeDiskGb: 20 });
    assert.equal(simulated.isSimulated, true);
    assert.equal(evaluateFit(simulated, huihui9b, 32768).rating, "too-big");
    assert.equal(
      pickModels(simulated, models, 32768).recommended?.model.id,
      "huihui-qwen3.5-4b-abliterated-q4-k-m"
    );
  });

  it("supports sort modes: best-fit, smallest-download, tested-first", () => {
    const mac = normalizeMachine({
      os: "macos",
      arch: "arm64",
      totalRamBytes: 16_000_000_000,
      freeDiskBytes: 50_000_000_000,
      gpu: { vendor: "apple", name: "Apple M2", vramBytes: 16_000_000_000, unifiedMemory: true },
    });

    const smallest = pickModels(mac, models, 32768, "smallest-download");
    assert.equal(smallest.ranked[0].model.id, "huihui-qwen3.5-4b-abliterated-q4-k-m");

    const testedFirst = pickModels(mac, models, 32768, "tested-first");
    assert.equal(testedFirst.ranked[0].model.id, "huihui-qwen3.5-9b-abliterated-q4-k-m");
  });

  it("computes pull download speed (MB/s) and ETA", () => {
    const tracker = new PullProgressTracker();
    const s1 = tracker.update("downloading", 10_000_000, 100_000_000, 1000);
    assert.equal(s1.percent, 10);
    assert.equal(s1.speedMBps, null);

    const s2 = tracker.update("downloading", 30_000_000, 100_000_000, 2000);
    assert.equal(s2.percent, 30);
    assert.equal(s2.speedMBps, 20);
    assert.equal(s2.etaSeconds, 4);
    assert.ok(s2.label.includes("20.0 MB/s"));
  });

  it("picks collision-safe aliases that never overwrite user-owned models", () => {
    const existing = new Set(["abliterated-huihui-qwen3.5-9b-32k:latest"]);
    const owned = new Set<string>();
    assert.equal(
      resolveSafeAlias("abliterated-huihui-qwen3.5-9b-32k", existing, owned),
      "abliterated-huihui-qwen3.5-9b-32k-v2"
    );

    const ownedSame = new Set(["abliterated-huihui-qwen3.5-9b-32k"]);
    assert.equal(
      resolveSafeAlias("abliterated-huihui-qwen3.5-9b-32k", existing, ownedSame),
      "abliterated-huihui-qwen3.5-9b-32k"
    );
  });

  it("returns actionable recovery hints for common errors", () => {
    assert.equal(getRecoveryHint("UNREACHABLE").action, "open-ollama");
    assert.equal(getRecoveryHint("DISK_FULL").action, "retry");
    assert.equal(getRecoveryHint("HTTP_ERROR", "redirect target not allowed").action, "copy-cli");
    assert.equal(getRecoveryHint("HTTP_ERROR", "unable to load model: out of memory").action, "downgrade-context");
  });
});
