#!/usr/bin/env node
import * as path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

const { loadCatalogFromDir, loadComputersFromDir } = require(
  path.join(repoRoot, "out", "src", "core", "schema.js")
);
const { normalizeMachine, formatGb } = require(path.join(repoRoot, "out", "src", "core", "machine.js"));
const { pickModels } = require(path.join(repoRoot, "out", "src", "core", "pick.js"));
const { analyzeCatalogCoverage } = require(path.join(repoRoot, "out", "src", "core", "catalog-coverage.js"));

const models = loadCatalogFromDir(path.join(repoRoot, "catalog", "models"));
const computers = loadComputersFromDir(path.join(repoRoot, "test-cases", "computers"));

const header = ["Computer", "Usable", "Free Disk", "Default Pick", "Working Models"];
console.log("| " + header.join(" | ") + " |");
console.log("| " + header.map(() => "---").join(" | ") + " |");

for (const c of computers) {
  const m = normalizeMachine(c);
  const res = pickModels(m, models, 32768);
  const workingCount = res.ranked.filter((r) => r.rating === "works-for-coding").length;
  const best = res.recommended ? res.recommended.model.id : "none";
  console.log(
    `| ${c.id} | ${formatGb(m.usableMemoryBytes)} | ${formatGb(m.freeDiskBytes)} | ${best} | ${workingCount}/${models.length} |`
  );
}

if (process.argv.includes("--coverage")) {
  const cov = analyzeCatalogCoverage(computers, models);
  console.log("");
  console.log(
    `Coverage: ${cov.coveredAt32k}/${cov.totalProfiles} (${cov.coveragePercent32k}%) at 32K, ${cov.coveredAt16k}/${cov.totalProfiles} at 16K, ${cov.coveredAt8k}/${cov.totalProfiles} at 8K.`
  );
  if (cov.gapProfileIds.length > 0) {
    console.log(`Hardware gaps (no 8K coding model): ${cov.gapProfileIds.join(", ")}`);
  }
}
