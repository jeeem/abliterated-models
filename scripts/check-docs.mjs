#!/usr/bin/env node
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

const mdFiles = [
  "README.md",
  "CONTRIBUTING.md",
  "SECURITY.md",
  ".github/PULL_REQUEST_TEMPLATE.md",
  ".github/ISSUE_TEMPLATE/bug-report.md",
  "CHANGELOG.md",
  "docs/architecture.md",
  "docs/catalog.md",
  "docs/common-errors.md",
  "docs/how-it-works.md",
  "docs/launch-metadata.md",
  "docs/review.md",
  "docs/settings.md",
  "docs/feature-ideas-50.md",
  "docs/feature-ideas-round-2.md",
  "docs/feature-ideas-round-3.md",
  "docs/feature-ideas-round-4.md",
  "docs/feature-ideas-round-5.md",
  "docs/feature-ideas-round-6.md",
  "docs/feature-ideas-round-7.md",
  "docs/feature-ideas-round-8.md",
  "docs/feature-ideas-round-9.md",
  "docs/feature-ideas-round-10.md",
  "docs/feature-ideas-round-11.md",
  "docs/feature-ideas-round-12.md",
];

const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
let failures = 0;

for (const rel of mdFiles) {
  const full = path.join(repoRoot, rel);
  if (!fs.existsSync(full)) {
    console.error(`MISSING: ${rel}`);
    failures++;
    continue;
  }
  const text = fs.readFileSync(full, "utf8");
  if (text.includes("\u2014")) {
    console.error(`EM DASH FOUND: ${rel}`);
    failures++;
  }
  if (EMOJI_RE.test(text)) {
    console.error(`EMOJI FOUND: ${rel}`);
    failures++;
  }
}

// Verify package.json version matches latest heading in CHANGELOG.md
const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, "package.json"), "utf8"));
const changelog = fs.readFileSync(path.join(repoRoot, "CHANGELOG.md"), "utf8");
const headingMatch = changelog.match(/^##\s+(\d+\.\d+\.\d+)/m);
if (!headingMatch || headingMatch[1] !== pkg.version) {
  console.error(
    `VERSION MISMATCH: package.json has ${pkg.version}, CHANGELOG.md top heading has ${headingMatch ? headingMatch[1] : "none"}`
  );
  failures++;
}

for (const reqFile of ["LICENSE", "SECURITY.md"]) {
  if (!fs.existsSync(path.join(repoRoot, reqFile))) {
    console.error(`MISSING REQUIRED FILE: ${reqFile}`);
    failures++;
  }
}

if (failures > 0) {
  process.exit(1);
}
console.log(`Docs & release hygiene check passed (${mdFiles.length} Markdown files, zero em dashes, zero emojis, version ${pkg.version} synced).`);
