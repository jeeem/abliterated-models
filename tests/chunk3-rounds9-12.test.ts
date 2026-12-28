import * as assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { describe, it } from "node:test";
import { buildAirgapManifest } from "../src/core/airgap-manifest";
import { planAliasMigration } from "../src/core/alias-planner";
import { formatBenchmarkComparison } from "../src/core/bench-compare";
import { summarizeBenchmarkRun } from "../src/core/bench-stats";
import { deriveModelCapabilities, filterModelsByCapability } from "../src/core/capabilities";
import { auditCatalogFreshness } from "../src/core/catalog-freshness";
import { buildChecksumVerifyCommand, verifySha256Match } from "../src/core/checksum-verify";
import { packFilesIntoBudget } from "../src/core/context-packer";
import { diffHardwareProfiles } from "../src/core/hardware-diff";
import { canQuantizedKvRescueContext, estimateKvCacheBytes } from "../src/core/kv-cache";
import { classifyModelLicense } from "../src/core/license-check";
import { normalizeMachine } from "../src/core/machine";
import { buildOllamaEnvConfig } from "../src/core/ollama-env";
import { recommendPowerProfile } from "../src/core/power-profile";
import { estimatePrefillLatency, formatWaitSeconds } from "../src/core/prefill-estimate";
import { computeReadinessScore } from "../src/core/readiness-score";
import { redactSensitiveText } from "../src/core/redact";
import { buildCatalogSummaryMarkdown } from "../src/core/release-summary";
import { formatSetupReport } from "../src/core/report";
import { loadCatalogFromDir, loadComputersFromDir } from "../src/core/schema";
import { validateExtensionSettings } from "../src/core/settings-validate";
import { routeCodingTask } from "../src/core/task-router";
import { analyzeAndPatchTemplate } from "../src/core/template-fix";
import { lintChatTemplate } from "../src/core/template-lint";

const repoRoot = path.resolve(__dirname, "..", "..");
const models = loadCatalogFromDir(path.join(repoRoot, "catalog", "models"));
const computers = loadComputersFromDir(path.join(repoRoot, "test-cases", "computers"));
const sampleModel = models[0]!;
const mac16 = normalizeMachine(computers.find((c) => c.os === "macos") ?? computers[0]!);
const cpuLaptop = normalizeMachine(computers.find((c) => c.gpu.vendor === "none") ?? computers[0]!);

describe("Chunk 3: Rounds 9, 10, 11, and 12 features", () => {
  // Round 9
  it("R9-1: estimates KV-cache monotonically (q4_0 < q8_0 < f16) and checks context rescue", () => {
    const f16 = estimateKvCacheBytes(9, 32768, "f16");
    const q8 = estimateKvCacheBytes(9, 32768, "q8_0");
    const q4 = estimateKvCacheBytes(9, 32768, "q4_0");
    assert.ok(q4.estimatedBytes < q8.estimatedBytes);
    assert.ok(q8.estimatedBytes < f16.estimatedBytes);
    assert.ok(q8.savingsVsF16Bytes > 0);

    const rescue = canQuantizedKvRescueContext(
      10_000_000_000 + Math.floor(q8.savingsVsF16Bytes * 0.5),
      10_000_000_000,
      9,
      32768
    );
    assert.equal(rescue.rescued, true);
    assert.equal(rescue.recommendedKvType, "q8_0");
  });

  it("R9-2: generates OS-appropriate Ollama environment variable snippets", () => {
    const macEnv = buildOllamaEnvConfig(mac16, { format: "launchctl" });
    assert.ok(macEnv.snippet.includes("launchctl setenv OLLAMA_FLASH_ATTENTION 1"));
    const winEnv = buildOllamaEnvConfig(cpuLaptop, { format: "powershell" });
    assert.ok(winEnv.snippet.includes('[Environment]::SetEnvironmentVariable("OLLAMA_KV_CACHE_TYPE"'));
    const sysd = buildOllamaEnvConfig(cpuLaptop, { format: "systemd" });
    assert.ok(sysd.snippet.includes("[Service]"));
    assert.ok(sysd.snippet.includes('Environment="OLLAMA_NUM_PARALLEL=1"'));
  });

  it("R9-3: summarizes Ollama timing samples into tok/s, TTFT, p50/p95, and grade", () => {
    const summary = summarizeBenchmarkRun([
      {
        promptEvalCount: 200,
        promptEvalDurationNs: 500_000_000, // 400 tok/s
        evalCount: 80,
        evalDurationNs: 2_000_000_000, // 40 tok/s
        loadDurationNs: 1_500_000_000, // cold load
      },
      {
        promptEvalCount: 200,
        promptEvalDurationNs: 500_000_000,
        evalCount: 80,
        evalDurationNs: 2_000_000_000,
        loadDurationNs: 20_000_000,
      },
    ]);
    assert.equal(summary.genTokPerSec, 40);
    assert.equal(summary.promptTokPerSec, 400);
    assert.equal(summary.coldLoadDetected, true);
    assert.equal(summary.grade, "instant");
    assert.equal(summary.p50GenMs, 2000);
    assert.equal(summarizeBenchmarkRun([]).sampleCount, 0);
  });

  it("R9-4: recommends plugged-in, battery-saver, and quiet-fan power profiles", () => {
    const plugged = recommendPowerProfile(mac16, "plugged-in", 32768);
    const battery = recommendPowerProfile(mac16, "battery-saver", 32768);
    const quiet = recommendPowerProfile(cpuLaptop, "quiet-fan", 32768);
    assert.equal(plugged.numCtx, 32768);
    assert.equal(battery.keepAlive, "2m");
    assert.equal(battery.think, false);
    assert.equal(quiet.threadRatio, 0.5);
    assert.equal(quiet.numCtx, 8192);
  });

  it("R9-5: predicts prompt prefill latency and warns on slow CPU large prompts", () => {
    const fast = estimatePrefillLatency(sampleModel, mac16, 4096);
    const slow = estimatePrefillLatency(sampleModel, cpuLaptop, 32768);
    assert.ok(slow.estimatedSeconds > fast.estimatedSeconds);
    assert.ok(slow.warning !== null);
    assert.equal(formatWaitSeconds(0.4), "<1s");
    assert.equal(formatWaitSeconds(75), "~1m 15s");
  });

  // Round 10
  it("R10-1: builds OS-native SHA-256 verification commands and validates digests", () => {
    assert.ok(buildChecksumVerifyCommand(sampleModel, "macos").includes("shasum -a 256"));
    assert.ok(buildChecksumVerifyCommand(sampleModel, "linux").includes("sha256sum"));
    assert.ok(buildChecksumVerifyCommand(sampleModel, "windows").includes("Get-FileHash"));

    const ok = verifySha256Match(sampleModel.sha256, sampleModel.sha256.toUpperCase());
    assert.equal(ok.validFormat, true);
    assert.equal(ok.matches, true);

    const bad = verifySha256Match(sampleModel.sha256, "not-a-sha");
    assert.equal(bad.validFormat, false);
    assert.equal(bad.matches, false);
  });

  it("R10-2: classifies model licenses into permissive, community-notice, and review-needed", () => {
    assert.equal(classifyModelLicense("Apache-2.0").tier, "permissive");
    assert.equal(classifyModelLicense("MIT").commercialFriendly, true);
    assert.equal(classifyModelLicense("Qwen License").tier, "community-notice");
    assert.equal(classifyModelLicense("Custom Proprietary").tier, "review-needed");
    assert.equal(classifyModelLicense("").tier, "review-needed");
  });

  it("R10-3: redacts usernames, home paths, non-loopback IPs, and tokens idempotently", () => {
    const raw =
      "Error in /Users/alice/code and /home/bob/app and C:\\Users\\carol\\proj from 192.168.1.42 with Bearer abcdef123456 and hf_secretToken12345 talking to 127.0.0.1";
    const cleaned = redactSensitiveText(raw);
    assert.equal(cleaned.includes("alice"), false);
    assert.equal(cleaned.includes("bob"), false);
    assert.equal(cleaned.includes("carol"), false);
    assert.equal(cleaned.includes("192.168.1.42"), false);
    assert.equal(cleaned.includes("abcdef123456"), false);
    assert.equal(cleaned.includes("hf_secretToken123456"), false);
    assert.equal(cleaned.includes("127.0.0.1"), true);
    assert.equal(redactSensitiveText(cleaned), cleaned);

    // Also verify formatSetupReport applies redaction
    const report = formatSetupReport({
      extensionVersion: "0.6.0",
      machine: mac16,
      ollamaRunning: true,
      ollamaVersion: "0.40.25",
      ollamaExtensionInstalled: true,
      defaultContextTokens: 32768,
      preferFastMode: false,
      installedModels: [],
      lastCheckSummary: "Failed at /Users/jimmy/secret with 10.0.0.5",
    });
    assert.equal(report.includes("jimmy"), false);
    assert.equal(report.includes("10.0.0.5"), false);
  });

  it("R10-4: lints Jinja chat templates for late-system bugs, unbalanced tags, and tool blocks", () => {
    const broken = '{% if tools %}{{ .Tools }}{% if x %}{{- raise_exception("System message must be at the beginning.") }}{% endif %}';
    const report = lintChatTemplate(broken, true);
    assert.equal(report.ok, false);
    assert.ok(report.issues.some((i) => i.code === "LATE_SYSTEM_BUG"));
    assert.ok(report.issues.some((i) => i.code === "UNBALANCED_IF"));
    assert.ok(report.issues.some((i) => i.code === "MISSING_TOOL_CALLS"));

    const clean = '{% if tools %}{{ .Tools }}{% endif %}{% for m in messages %}{{ m.tool_calls }}{% endfor %}';
    const good = lintChatTemplate(clean, true);
    assert.equal(good.ok, true);
    assert.equal(good.issues.length, 0);

    // Patched template should clear LATE_SYSTEM_BUG
    const buggyOnly =
      '{% if message.role == "system" %}{{- raise_exception("System message must be at the beginning.") }}{% endif %}{{ .Tools }}{{ .ToolCalls }}';
    const patched = analyzeAndPatchTemplate(buggyOnly);
    assert.equal(lintChatTemplate(patched.patchedTemplate, true).ok, true);
  });

  it("R10-5: builds deterministic air-gapped GGUF transfer manifest", () => {
    const manifest = buildAirgapManifest(sampleModel);
    assert.equal(manifest.schemaVersion, 1);
    assert.equal(manifest.sha256, sampleModel.sha256);
    assert.ok(manifest.downloadUrl.startsWith("https://huggingface.co/"));
    assert.ok(manifest.offlineModelfile.includes(`FROM ./${sampleModel.hfFile}`));
    assert.ok(manifest.offlineCreateCommand.includes(sampleModel.contextAlias));
  });

  // Round 11
  it("R11-1: routes coding tasks to fast vs high-capacity installed models", () => {
    const small = [...models].sort((a, b) => a.parametersB - b.parametersB)[0]!;
    const large = [...models].sort((a, b) => b.parametersB - a.parametersB)[0]!;
    const installed = [{ name: small.contextAlias }, { name: large.contextAlias }];

    const commitDecision = routeCodingTask("commit-msg", installed, models);
    const refactorDecision = routeCodingTask("refactor", installed, models);
    assert.equal(commitDecision.selectedModelName, small.contextAlias);
    assert.equal(refactorDecision.selectedModelName, large.contextAlias);
    assert.equal(routeCodingTask("explain", [], models).selectedModelName, null);
  });

  it("R11-2: packs workspace files by priority into prompt token budget", () => {
    const res = packFilesIntoBudget(
      [
        { path: "src/ref.ts", chars: 3600, language: "typescript", priority: "reference" },
        { path: "src/active.ts", chars: 1800, language: "typescript", priority: "active" },
        { path: "src/util.ts", chars: 1800, language: "typescript", priority: "imported" },
      ],
      1100
    );
    assert.deepEqual(
      res.included.map((f) => f.path),
      ["src/active.ts", "src/util.ts"]
    );
    assert.equal(res.dropped.length, 1);
    assert.equal(res.dropped[0]!.path, "src/ref.ts");
    assert.equal(res.activeFileExceededBudget, false);
  });

  it("R11-3: derives deterministic model capability badges and filters by capability", () => {
    for (const m of models) {
      const cap = deriveModelCapabilities(m);
      assert.ok(cap.badges.length >= 2, `Expected >= 2 badges for ${m.id}`);
    }
    const toolModels = filterModelsByCapability(models, ["tool-calling", "abliterated"]);
    assert.ok(toolModels.length > 0);
  });

  it("R11-4: plans zero-redownload alias migrations for legacy installed names", () => {
    const baseLegacy = sampleModel.contextAlias.replace(/-(32k|16k|8k)$/, "");
    const plan = planAliasMigration([baseLegacy, "custom-user-model:latest"], models);
    assert.equal(plan.tidy, false);
    assert.equal(plan.steps.length, 1);
    assert.ok(plan.steps[0]!.command.includes(`ollama cp ${baseLegacy} ${sampleModel.contextAlias}`));

    const cleanPlan = planAliasMigration([sampleModel.contextAlias], models);
    assert.equal(cleanPlan.tidy, true);
  });

  it("R11-5: formats side-by-side benchmark comparison Markdown cleanly", () => {
    const md = formatBenchmarkComparison([
      { modelName: "slow-14b", genTokPerSec: 12.4, promptTokPerSec: 140, ttftMs: 420, memoryBytes: 9_500_000_000, toolCheckPassed: true },
      { modelName: "fast-4b", genTokPerSec: 48.2, promptTokPerSec: 520, ttftMs: 110, memoryBytes: 3_200_000_000, toolCheckPassed: true },
    ]);
    assert.ok(md.includes("**fast-4b** (top)"));
    assert.equal(md.includes("\u2014"), false);
  });

  // Round 12
  it("R12-1: audits catalog freshness and runs scripts/audit-catalog.mjs CLI cleanly", () => {
    const freshReport = auditCatalogFreshness(models, "2026-12-24", 90);
    assert.equal(freshReport.items.length, models.length);
    assert.equal(freshReport.failedCount, 0);

    const staleReport = auditCatalogFreshness(models, "2028-12-24", 30);
    assert.ok(staleReport.staleCount > 0 || staleReport.untestedCount > 0);

    const cliOut = execFileSync(process.execPath, [path.join(repoRoot, "scripts", "audit-catalog.mjs")], {
      encoding: "utf8",
    });
    assert.ok(cliOut.includes("Catalog audit:"));
    assert.ok(cliOut.includes("integrity=ok"));
  });

  it("R12-2: validates and clamps malformed extension settings safely", () => {
    const res = validateExtensionSettings({
      ollamaBaseUrl: "ftp://bad-host",
      defaultContextTokens: 12000,
      preferFastMode: "yes",
      showStatusBarItem: 123,
    });
    assert.equal(res.hadCorrections, true);
    assert.equal(res.settings.ollamaBaseUrl, "http://127.0.0.1:11434");
    assert.equal(res.settings.defaultContextTokens, 8192);
    assert.equal(res.settings.preferFastMode, false);
    assert.equal(res.settings.showStatusBarItem, true);
    assert.equal(res.warnings.length, 4);
  });

  it("R12-3: computes 0-100 local coding readiness scorecard with ordered next steps", () => {
    const ready = computeReadinessScore({
      ollamaRunning: true,
      ollamaVersionOk: true,
      ollamaExtensionInstalled: true,
      hasRecommendedModelInstalled: true,
      activeModelCheckedOk: true,
      freeDiskBytes: 40_000_000_000,
    });
    assert.equal(ready.score, 100);
    assert.equal(ready.label, "Ready");
    assert.equal(ready.nextSteps.length, 0);

    const empty = computeReadinessScore({
      ollamaRunning: false,
      ollamaVersionOk: false,
      ollamaExtensionInstalled: false,
      hasRecommendedModelInstalled: false,
      activeModelCheckedOk: false,
      freeDiskBytes: 1_000_000_000,
    });
    assert.equal(empty.score, 0);
    assert.equal(empty.label, "Needs setup");
    assert.ok(empty.nextSteps.length >= 3);
  });

  it("R12-4: detects meaningful hardware profile diffs while ignoring <5GB disk noise", () => {
    const tinyDiskDrift = { ...mac16, freeDiskBytes: mac16.freeDiskBytes - 1_500_000_000 };
    assert.equal(diffHardwareProfiles(mac16, tinyDiskDrift).changed, false);

    const bigRamUpgrade = { ...mac16, totalRamBytes: mac16.totalRamBytes + 16_000_000_000 };
    const diff = diffHardwareProfiles(mac16, bigRamUpgrade);
    assert.equal(diff.changed, true);
    assert.ok(diff.reasons.some((r) => r.includes("Total RAM increased")));
  });

  it("R12-5: builds zero-emoji zero-em-dash catalog summary Markdown and verifies all package.json commands are registered", () => {
    const md = buildCatalogSummaryMarkdown(models, computers);
    assert.ok(md.includes("## Catalog Summary"));
    assert.ok(md.includes(`Verified catalog models: ${models.length}`));
    assert.equal(md.includes("\u2014"), false);

    const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, "package.json"), "utf8")) as {
      contributes: { commands: { command: string }[] };
    };
    const extSrc = fs.readFileSync(path.join(repoRoot, "src", "extension.ts"), "utf8");
    for (const cmd of pkg.contributes.commands) {
      assert.ok(
        extSrc.includes(`"${cmd.command}"`),
        `Contributed command ${cmd.command} is not registered in src/extension.ts`
      );
    }
  });
});
