#!/usr/bin/env node
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

const { loadCatalogFromDir, loadComputersFromDir } = await import(
  path.join(repoRoot, "out/src/core/schema.js")
);
const { auditCatalogIntegrity } = await import(
  path.join(repoRoot, "out/src/core/catalog-audit.js")
);
const { auditCatalogFreshness } = await import(
  path.join(repoRoot, "out/src/core/catalog-freshness.js")
);
const { buildCatalogSummaryMarkdown } = await import(
  path.join(repoRoot, "out/src/core/release-summary.js")
);

const args = new Set(process.argv.slice(2));
const models = loadCatalogFromDir(path.join(repoRoot, "catalog", "models"));
const computers = loadComputersFromDir(path.join(repoRoot, "test-cases", "computers"));

if (args.has("--summary")) {
  console.log(buildCatalogSummaryMarkdown(models, computers));
  process.exit(0);
}

const todayIso = new Date().toISOString().slice(0, 10);
const integrity = auditCatalogIntegrity(models);
const freshness = auditCatalogFreshness(models, todayIso, 90);

if (args.has("--json")) {
  console.log(JSON.stringify({ integrity, freshness }, null, 2));
} else {
  console.log(
    `Catalog audit: ${models.length} models | integrity=${integrity.ok ? "ok" : "issues"} (${integrity.issues.length} issues) | fresh=${freshness.freshCount}, pilot=${freshness.pilotCount}, stale=${freshness.staleCount}, untested=${freshness.untestedCount}, failed=${freshness.failedCount}`
  );
  for (const issue of integrity.issues) {
    console.error(`  [integrity] ${issue}`);
  }
}

if (!integrity.ok || (args.has("--strict") && !freshness.allVerified)) {
  process.exit(1);
}
