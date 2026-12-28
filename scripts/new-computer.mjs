#!/usr/bin/env node
import * as fs from "node:fs";
import * as path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) {
        out[key] = true;
      } else {
        out[key] = next;
        i++;
      }
    }
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
if (!args.id || !args.os || !args.ram || !args.disk) {
  console.error(
    "Usage: node scripts/new-computer.mjs --id <slug> --os <macos|windows|linux> --ram <GB> --disk <GB> [--arch arm64|x64] [--vendor apple|nvidia|amd|intel|none] [--vram <GB>] [--unified] [--dry-run]"
  );
  process.exit(1);
}

const { loadCatalogFromDir, validateComputerProfile, validatePickTestCase } = require(
  path.join(repoRoot, "out", "src", "core", "schema.js")
);
const { normalizeMachine } = require(path.join(repoRoot, "out", "src", "core", "machine.js"));
const { pickModels } = require(path.join(repoRoot, "out", "src", "core", "pick.js"));

const GB = 1_000_000_000;
const ramBytes = Math.round(Number(args.ram) * GB);
const diskBytes = Math.round(Number(args.disk) * GB);
const vendor = args.vendor ?? (args.os === "macos" ? "apple" : "none");
const unified = Boolean(args.unified) || vendor === "apple";
const vramBytes = args.vram ? Math.round(Number(args.vram) * GB) : unified ? ramBytes : null;

const profile = {
  id: String(args.id),
  label: args.label ?? `${args.os} ${args.ram} GB RAM (${args.disk} GB free disk)`,
  os: String(args.os),
  arch: String(args.arch ?? (args.os === "macos" ? "arm64" : "x64")),
  totalRamBytes: ramBytes,
  freeDiskBytes: diskBytes,
  gpu: {
    vendor,
    name: args.gpu ?? (vendor === "none" ? "No dedicated GPU" : `${vendor} GPU`),
    vramBytes,
    unifiedMemory: unified,
  },
};

const compErrors = validateComputerProfile(profile);
if (compErrors.length > 0) {
  console.error("Invalid computer profile:", compErrors.join(" "));
  process.exit(1);
}

const catalog = loadCatalogFromDir(path.join(repoRoot, "catalog", "models"));
const machine = normalizeMachine(profile);
const result = pickModels(machine, catalog, 32768);
const expectedRatings = {};
for (const ev of result.ranked) {
  expectedRatings[ev.model.id] = ev.rating;
}

const pickCase = {
  computerId: profile.id,
  targetContext: 32768,
  expectedBestModelId: result.recommended ? result.recommended.model.id : null,
  expectedRatings,
};

const pickErrors = validatePickTestCase(pickCase);
if (pickErrors.length > 0) {
  console.error("Invalid pick case:", pickErrors.join(" "));
  process.exit(1);
}

if (args["dry-run"]) {
  console.log(JSON.stringify({ profile, pickCase }, null, 2));
  process.exit(0);
}

const compPath = path.join(repoRoot, "test-cases", "computers", `${profile.id}.json`);
const pickPath = path.join(repoRoot, "test-cases", "picks", `${profile.id}.json`);
fs.writeFileSync(compPath, JSON.stringify(profile, null, 2) + "\n");
fs.writeFileSync(pickPath, JSON.stringify(pickCase, null, 2) + "\n");
console.log(`Created ${compPath} and ${pickPath}`);
