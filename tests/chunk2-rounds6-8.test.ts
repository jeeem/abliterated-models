import * as assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import * as path from "node:path";
import { describe, it } from "node:test";
import { analyzeCatalogCoverage } from "../src/core/catalog-coverage";
import { buildCleanupPlan } from "../src/core/cleanup-plan";
import { computeContextHeadroom } from "../src/core/context-headroom";
import { getOllamaStartGuide } from "../src/core/daemon-cmd";
import { detectInstalledDrift } from "../src/core/digest-drift";
import { normalizeMachine } from "../src/core/machine";
import { buildModelfile } from "../src/core/modelfile";
import { diffPickSnapshots } from "../src/core/pick-diff";
import { classifyPullFailure } from "../src/core/pull-retry";
import { estimateQuantTradeoff, normalizeQuantName } from "../src/core/quant-tradeoff";
import { recommendRuntimeParams } from "../src/core/runtime-params";
import { loadCatalogFromDir, loadComputersFromDir } from "../src/core/schema";
import { buildOfflineSetupScript } from "../src/core/setup-bundle";
import { getSystemPromptPreset, SYSTEM_PROMPT_PRESETS } from "../src/core/system-prompts";
import { parseOllamaTag, sanitizeOllamaTag } from "../src/core/tag-sanitize";
import { gradeToolCallResult } from "../src/core/tool-audit";
import { adviseHardwareUpgrade } from "../src/core/upgrade-advisor";
import { OllamaClient, OllamaError } from "../src/ollama";

const repoRoot = path.resolve(__dirname, "..", "..");
const models = loadCatalogFromDir(path.join(repoRoot, "catalog", "models"));
const computers = loadComputersFromDir(path.join(repoRoot, "test-cases", "computers"));
const sampleModel = models[0]!;

describe("Chunk 2: Rounds 6, 7, and 8 features", () => {
  it("R6-1: generates reproducible Modelfile with FROM, parameters, system prompt, and template", () => {
    const mf = buildModelfile(sampleModel, {
      numCtx: 32768,
      temperature: 0.15,
      repeatPenalty: 1.08,
      systemPromptPreset: "strict-diff",
      patchedTemplate: "{{ .Prompt }}",
      stopSequences: ["<|im_end|>"],
    });
    assert.ok(mf.includes(`FROM ${sampleModel.ollamaTag}`));
    assert.ok(mf.includes("PARAMETER num_ctx 32768"));
    assert.ok(mf.includes("PARAMETER temperature 0.15"));
    assert.ok(mf.includes('PARAMETER stop "<|im_end|>"'));
    assert.ok(mf.includes("SYSTEM "));
    assert.ok(mf.includes("TEMPLATE "));
    assert.ok(mf.includes(sampleModel.sha256));
  });

  it("R6-2: provides token-efficient coding system prompt presets", () => {
    assert.equal(SYSTEM_PROMPT_PRESETS.length, 4);
    const concise = getSystemPromptPreset("concise-coder");
    assert.ok(concise);
    assert.ok(concise.estimatedTokens > 0 && concise.estimatedTokens < 80);
    assert.equal(getSystemPromptPreset("unknown-preset"), null);
  });

  it("R6-3: recommends hardware-aware keep_alive, num_batch, and temperature", () => {
    const tightCpu = normalizeMachine({
      os: "linux",
      arch: "x64",
      totalRamBytes: 10e9,
      freeDiskBytes: 40e9,
      gpu: { vendor: "none", name: "CPU", vramBytes: null, unifiedMemory: false },
    });
    const cpuRec = recommendRuntimeParams(tightCpu, sampleModel, "coding");
    assert.equal(cpuRec.keepAlive, "2m");
    assert.equal(cpuRec.numBatch, 128);
    assert.equal(cpuRec.temperature, 0.15);

    const bigMac = normalizeMachine({
      os: "macos",
      arch: "arm64",
      totalRamBytes: 64e9,
      freeDiskBytes: 200e9,
      gpu: { vendor: "apple", name: "Apple M2 Ultra", vramBytes: 64e9, unifiedMemory: true },
    });
    const bigRec = recommendRuntimeParams(bigMac, sampleModel, "chat");
    assert.equal(bigRec.keepAlive, "30m");
    assert.equal(bigRec.numBatch, 512);
    assert.equal(bigRec.temperature, 0.6);
  });

  it("R6-4: grades tool-call latency and detects plain-text JSON fallback", () => {
    const fast = gradeToolCallResult({
      ok: true,
      hasToolsCapability: true,
      madeValidToolCall: true,
      toolCallName: "read_file",
      toolCallArgs: { path: "src/index.ts" },
      thinkEnabled: false,
      durationMs: 1200,
    });
    assert.equal(fast.grade, "fast");
    assert.equal(fast.passed, true);
    assert.equal(fast.advice, null);

    const slowThink = gradeToolCallResult({
      ok: true,
      hasToolsCapability: true,
      madeValidToolCall: true,
      toolCallName: "read_file",
      toolCallArgs: { path: "src/index.ts" },
      thinkEnabled: true,
      durationMs: 24000,
    });
    assert.equal(slowThink.grade, "sluggish");
    assert.ok(slowThink.advice?.includes("Fast coding mode"));

    const fallback = gradeToolCallResult({
      ok: false,
      hasToolsCapability: true,
      madeValidToolCall: false,
      toolCallName: null,
      toolCallArgs: null,
      thinkEnabled: false,
      durationMs: 3000,
      rawAssistantContent: '{"name": "read_file", "arguments": {"path": "src/index.ts"}}',
    });
    assert.equal(fallback.likelyTextFallback, true);
    assert.ok(fallback.advice?.includes("plain text"));
  });

  it("R6-5: calculates context window headroom across healthy, tight, and overflow", () => {
    const healthy = computeContextHeadroom(32768, 50, 2000, 1000, 1024);
    assert.equal(healthy.status, "healthy");
    assert.equal(healthy.tip, null);

    const tight = computeContextHeadroom(8192, 100, 5000, 800, 1024);
    assert.equal(tight.status, "tight");
    assert.ok(tight.tip?.includes("75%"));

    const overflow = computeContextHeadroom(8192, 200, 7500, 500, 1024);
    assert.equal(overflow.status, "overflow");
    assert.equal(overflow.remainingPromptTokens, 0);
  });

  it("R7-1: resolves OS-specific Ollama daemon start commands and log paths", () => {
    assert.ok(getOllamaStartGuide("macos").primaryCommand.includes("Ollama"));
    assert.ok(getOllamaStartGuide("linux").primaryCommand.includes("systemctl"));
    assert.ok(getOllamaStartGuide("windows").primaryCommand.includes("ollama serve"));
  });

  it("R7-2: detects offline installed model drift (missing digest, quant mismatch, size drift)", () => {
    const report = detectInstalledDrift(
      [
        {
          name: sampleModel.contextAlias,
          size: sampleModel.fileBytes,
          digest: "abcdef1234567890",
          quantization: sampleModel.quantization,
        },
        {
          name: sampleModel.ollamaTag,
          size: sampleModel.fileBytes,
          digest: "abcdef1234567890",
          quantization: "Q2_K",
        },
      ],
      models
    );
    assert.equal(report.checkedCount, 2);
    assert.equal(report.driftedCount, 1);
    assert.equal(report.items[1]?.kind, "quant-mismatch");

    const badDigest = detectInstalledDrift(
      [{ name: sampleModel.contextAlias, size: sampleModel.fileBytes, digest: "" }],
      models
    );
    assert.equal(badDigest.items[0]?.kind, "missing-digest");
  });

  it("R7-3: builds disk cleanup savings plan while protecting the active model", () => {
    const plan = buildCleanupPlan(
      [
        { name: "active-model", size: 8e9 },
        { name: "unused-large", size: 6e9 },
        { name: "unused-small", size: 2e9 },
      ],
      "active-model",
      models,
      5e9
    );
    assert.equal(plan.canReachTarget, true);
    assert.equal(plan.steps.length, 1);
    assert.equal(plan.steps[0]?.modelName, "unused-large");
    assert.equal(
      plan.steps.some((s) => s.modelName === "active-model"),
      false
    );
  });

  it("R7-4: classifies pull failures and never retries disk-full or manifest-missing", () => {
    const disk = classifyPullFailure("write blob: ENOSPC no space left on device", 1);
    assert.equal(disk.category, "disk-full");
    assert.equal(disk.retryable, false);

    const missing = classifyPullFailure("HTTP 404 manifest unknown", 1);
    assert.equal(missing.category, "manifest-missing");
    assert.equal(missing.retryable, false);

    const net1 = classifyPullFailure("read tcp: ECONNRESET", 1);
    assert.equal(net1.category, "network-drop");
    assert.equal(net1.retryable, true);
    assert.equal(net1.nextDelayMs, 2000);

    const net4 = classifyPullFailure("read tcp: ECONNRESET", 4);
    assert.equal(net4.retryable, false);
    assert.equal(net4.nextDelayMs, null);
  });

  it("R7-5: sanitizes and parses Ollama tags and blocks shell injection in OllamaClient", async () => {
    const valid = parseOllamaTag("hf.co/HauhauCS/Qwen3.5-9B-Uncensored-HauhauCS-Aggressive:Q4_K_M");
    assert.ok(valid);
    assert.equal(valid.registry, "hf.co");
    assert.equal(valid.tag, "Q4_K_M");

    assert.equal(sanitizeOllamaTag("qwen3; rm -rf /").valid, false);
    assert.equal(sanitizeOllamaTag("../escape:latest").valid, false);
    assert.equal(sanitizeOllamaTag("model\nwhoami").valid, false);

    const client = new OllamaClient("http://127.0.0.1:11434");
    await assert.rejects(
      () => client.pullModel("bad;rm -rf /"),
      (err: unknown) => err instanceof OllamaError
    );
  });

  it("R8-1: estimates GGUF quantization tradeoffs across Q2_K to Q8_0", () => {
    assert.equal(normalizeQuantName("q4_k_m"), "Q4_K_M");
    assert.equal(normalizeQuantName("unknown"), null);

    const up = estimateQuantTradeoff(6e9, "Q4_K_M", "Q8_0");
    assert.ok(up.estimatedBytes > 9e9);
    assert.ok(up.deltaBytes > 0);
    assert.equal(up.qualityTier, "near-lossless");

    const down = estimateQuantTradeoff(6e9, "Q4_K_M", "Q2_K");
    assert.ok(down.deltaBytes < 0);
    assert.equal(down.qualityTier, "low");
  });

  it("R8-2: advises freeing disk before buying hardware, and detects memory upgrades", () => {
    const lowDisk = normalizeMachine({
      os: "linux",
      arch: "x64",
      totalRamBytes: 16e9,
      freeDiskBytes: 3e9,
      gpu: { vendor: "nvidia", name: "RTX 3060", vramBytes: 12e9, unifiedMemory: false },
    });
    const diskAdvice = adviseHardwareUpgrade(lowDisk, models);
    assert.equal(diskAdvice.action, "free-disk");
    assert.ok(diskAdvice.additionalDiskGb >= 1);

    const hugeMac = normalizeMachine({
      os: "macos",
      arch: "arm64",
      totalRamBytes: 64e9,
      freeDiskBytes: 200e9,
      gpu: { vendor: "apple", name: "Apple M2 Studio", vramBytes: 64e9, unifiedMemory: true },
    });
    const optAdvice = adviseHardwareUpgrade(hugeMac, models);
    assert.equal(optAdvice.action, "already-optimal");
  });

  it("R8-3: diffs pick snapshots and runs scripts/diff-picks.mjs cleanly", () => {
    const diff = diffPickSnapshots(
      [{ computerId: "mac-16", bestModelId: "model-a", workingCount: 3 }],
      [{ computerId: "mac-16", bestModelId: "model-b", workingCount: 4 }]
    );
    assert.equal(diff.changedCount, 1);
    assert.equal(diff.changes[0]?.afterModelId, "model-b");

    const out = execFileSync(process.execPath, [path.join(repoRoot, "scripts", "diff-picks.mjs")], {
      encoding: "utf8",
    });
    assert.ok(out.includes("Pick diff clean:"));
  });

  it("R8-4: generates safe bash and PowerShell offline setup scripts", () => {
    const bash = buildOfflineSetupScript(sampleModel, {
      targetContext: 32768,
      os: "macos",
    });
    assert.ok(bash.includes("set -euo pipefail"));
    assert.ok(bash.includes(`ollama pull "${sampleModel.ollamaTag}"`));
    assert.ok(bash.includes(`ollama create "${sampleModel.contextAlias}"`));

    const ps = buildOfflineSetupScript(sampleModel, {
      targetContext: 16384,
      os: "windows",
    });
    assert.ok(ps.includes('$ErrorActionPreference = "Stop"'));
    assert.ok(ps.includes("Invoke-RestMethod"));
  });

  it("R8-5: analyzes catalog coverage across all computer profiles and supports matrix --coverage", () => {
    const cov = analyzeCatalogCoverage(computers, models);
    assert.equal(cov.totalProfiles, computers.length);
    assert.equal(cov.totalModels, models.length);
    assert.ok(cov.coveredAt32k > 0);
    assert.ok(cov.coveragePercent32k >= 50);

    const matrixOut = execFileSync(
      process.execPath,
      [path.join(repoRoot, "scripts", "print-matrix.mjs"), "--coverage"],
      { encoding: "utf8" }
    );
    assert.ok(matrixOut.includes("Coverage:"));
  });
});
