import * as assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import * as path from "node:path";
import { describe, it } from "node:test";
import { compareTwoModels } from "../src/core/compare";
import { exportComputerProfileJson } from "../src/core/export-profile";
import { MAX_POLL_DELAY_MS, MIN_POLL_DELAY_MS, nextPollDelayMs } from "../src/core/health-poll";
import { normalizeMachine } from "../src/core/machine";
import { findOrphanManagedModels } from "../src/core/orphans";
import { runPreflightCheck } from "../src/core/preflight";
import { loadCatalogFromDir, validateComputerProfile } from "../src/core/schema";
import { checkOllamaVersion } from "../src/core/version-check";
import { recommendContextForWorkspace } from "../src/core/workspace-context";

const repoRoot = path.resolve(__dirname, "..", "..");
const models = loadCatalogFromDir(path.join(repoRoot, "catalog", "models"));
const huihui9b = models.find((m) => m.id === "huihui-qwen3.5-9b-abliterated-q4-k-m")!;
const huihui4b = models.find((m) => m.id === "huihui-qwen3.5-4b-abliterated-q4-k-m")!;

describe("Round 2 core features", () => {
  it("blocks multi-GB download pre-flight when disk space is too low and suggests smaller model", () => {
    const lowDisk = normalizeMachine({
      os: "linux",
      arch: "x64",
      totalRamBytes: 32_000_000_000,
      freeDiskBytes: 9_000_000_000,
      gpu: { vendor: "none", name: "CPU", vramBytes: null, unifiedMemory: false },
    });

    const res = runPreflightCheck(lowDisk, huihui9b, models, 32768);
    assert.equal(res.allowed, false);
    assert.equal(res.severity, "block");
    assert.equal(res.suggestedAlternativeId, huihui4b.id);

    const okRes = runPreflightCheck(lowDisk, huihui4b, models, 32768);
    assert.equal(okRes.allowed, true);
    assert.equal(okRes.severity, "ok");
  });

  it("recommends workspace-aware context capped by machine limit", () => {
    assert.equal(
      recommendContextForWorkspace({ fileCount: 5, largestFileBytes: 4000 }, 32768).recommendedContext,
      8192
    );
    assert.equal(
      recommendContextForWorkspace({ fileCount: 60, largestFileBytes: 20000 }, 32768).recommendedContext,
      16384
    );
    assert.equal(
      recommendContextForWorkspace({ fileCount: 500, largestFileBytes: 120000 }, 32768).recommendedContext,
      32768
    );
    assert.equal(
      recommendContextForWorkspace({ fileCount: 500, largestFileBytes: 120000 }, 16384).recommendedContext,
      16384
    );
  });

  it("audits Ollama semver against 0.17.6 minimum recommended version", () => {
    assert.equal(checkOllamaVersion("0.40.25").meetsRecommended, true);
    assert.equal(checkOllamaVersion("0.17.6").meetsRecommended, true);
    assert.equal(checkOllamaVersion("0.15.2").meetsRecommended, false);
    assert.equal(checkOllamaVersion("unknown").meetsRecommended, false);
  });

  it("detects stale tracked entries and orphaned context copies", () => {
    const owned = new Set([
      "ghost-model-removed-externally",
      huihui9b.contextAlias,
    ]);
    const currentTags = new Set([huihui9b.contextAlias]);
    const report = findOrphanManagedModels(owned, currentTags, models);

    assert.equal(report.hasIssues, true);
    assert.deepEqual(report.staleTrackedNames, ["ghost-model-removed-externally"]);
    assert.deepEqual(report.orphanedContextCopies, [huihui9b.contextAlias]);
  });

  it("compares two catalog models side-by-side with deltas and winner", () => {
    const mac = normalizeMachine({
      os: "macos",
      arch: "arm64",
      totalRamBytes: 16_000_000_000,
      freeDiskBytes: 50_000_000_000,
      gpu: { vendor: "apple", name: "Apple M2", vramBytes: 16_000_000_000, unifiedMemory: true },
    });

    const cmp = compareTwoModels(huihui9b, huihui4b, mac, 32768);
    assert.equal(cmp.winnerId, huihui9b.id);
    assert.ok(cmp.sizeDiffBytes > 0);
    assert.ok(cmp.lines.some((l) => l.includes("Recommended pick")));
  });

  it("exports an anonymized schema-valid computer profile JSON", () => {
    const mac = normalizeMachine({
      os: "macos",
      arch: "arm64",
      totalRamBytes: 24_000_000_000,
      freeDiskBytes: 120_000_000_000,
      gpu: { vendor: "apple", name: "Apple M3 Pro", vramBytes: 24_000_000_000, unifiedMemory: true },
    });

    const exported = exportComputerProfileJson(mac);
    assert.deepEqual(validateComputerProfile(exported.profile), []);
    assert.equal(exported.json.includes("/Users/"), false);
  });

  it("computes bounded exponential backoff delays for offline Ollama polling", () => {
    assert.equal(nextPollDelayMs(0), MIN_POLL_DELAY_MS);
    assert.equal(nextPollDelayMs(1), 4000);
    assert.equal(nextPollDelayMs(2), 8000);
    assert.equal(nextPollDelayMs(10), MAX_POLL_DELAY_MS);
  });

  it("scaffolds a valid computer profile + pick case via scripts/new-computer.mjs --dry-run", () => {
    const out = execFileSync(
      process.execPath,
      [
        path.join(repoRoot, "scripts", "new-computer.mjs"),
        "--id",
        "dry-run-mac-32gb",
        "--os",
        "macos",
        "--ram",
        "32",
        "--disk",
        "120",
        "--dry-run",
      ],
      { encoding: "utf8" }
    );
    const parsed = JSON.parse(out) as { profile: { id: string }; pickCase: { expectedBestModelId: string } };
    assert.equal(parsed.profile.id, "dry-run-mac-32gb");
    assert.equal(parsed.pickCase.expectedBestModelId, huihui9b.id);
  });
});
