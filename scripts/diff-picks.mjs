#!/usr/bin/env node
import * as path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

const { loadCatalogFromDir, loadComputersFromDir, loadPickCasesFromDir } = require(
  path.join(repoRoot, "out", "src", "core", "schema.js")
);
const { normalizeMachine } = require(path.join(repoRoot, "out", "src", "core", "machine.js"));
const { pickModels } = require(path.join(repoRoot, "out", "src", "core", "pick.js"));
const { diffPickSnapshots } = require(path.join(repoRoot, "out", "src", "core", "pick-diff.js"));

const models = loadCatalogFromDir(path.join(repoRoot, "catalog", "models"));
const computers = loadComputersFromDir(path.join(repoRoot, "test-cases", "computers"));
const pickCases = loadPickCasesFromDir(path.join(repoRoot, "test-cases", "picks"));
const computerById = new Map(computers.map((c) => [c.id, c]));

const expected = [];
const actual = [];

for (const tc of pickCases) {
  const c = computerById.get(tc.computerId);
  if (!c) continue;
  const machine = normalizeMachine(c);
  const res = pickModels(machine, models, tc.targetContext);
  const expectedWorking = Object.values(tc.expectedRatings).filter((r) => r === "works-for-coding").length;
  const actualWorking = res.ranked.filter((r) => r.rating === "works-for-coding").length;

  expected.push({
    computerId: tc.computerId,
    bestModelId: tc.expectedBestModelId,
    workingCount: expectedWorking,
  });
  actual.push({
    computerId: tc.computerId,
    bestModelId: res.recommended ? res.recommended.model.id : null,
    workingCount: actualWorking,
  });
}

const report = diffPickSnapshots(expected, actual);
if (process.argv.includes("--json")) {
  console.log(JSON.stringify(report, null, 2));
} else if (report.changedCount === 0) {
  console.log(`Pick diff clean: all ${report.totalProfiles} computer profiles match expected recommendations.`);
} else {
  console.log(`Pick diff detected ${report.changedCount} change(s) across ${report.totalProfiles} profiles:`);
  console.log("| Computer | Expected Best | Actual Best | Working Count |");
  console.log("| --- | --- | --- | --- |");
  for (const ch of report.changes) {
    console.log(
      `| ${ch.computerId} | ${ch.beforeModelId ?? "none"} | ${ch.afterModelId ?? "none"} | ${ch.beforeWorkingCount} -> ${ch.afterWorkingCount} |`
    );
  }
}

if (report.changedCount > 0) {
  process.exit(1);
}
