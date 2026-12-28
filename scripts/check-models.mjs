#!/usr/bin/env node
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const catalogDir = path.resolve(__dirname, "..", "catalog", "models");

async function checkModel(file) {
  const fullPath = path.join(catalogDir, file);
  const model = JSON.parse(fs.readFileSync(fullPath, "utf8"));

  const [infoRes, treeRes] = await Promise.all([
    fetch(`https://huggingface.co/api/models/${model.hfRepo}`),
    fetch(`https://huggingface.co/api/models/${model.hfRepo}/tree/main`),
  ]);

  if (!infoRes.ok || !treeRes.ok) {
    return {
      file,
      ok: false,
      detail: `HTTP ${infoRes.status}/${treeRes.status} for ${model.hfRepo}`,
    };
  }

  const info = await infoRes.json();
  const tree = await treeRes.json();
  const entry = Array.isArray(tree) ? tree.find((f) => f.path === model.hfFile) : null;

  if (!entry) {
    return { file, ok: false, detail: `Missing file ${model.hfFile} in ${model.hfRepo}` };
  }

  const issues = [];
  if (entry.size !== model.fileBytes) {
    issues.push(`size mismatch (catalog ${model.fileBytes}, HF ${entry.size})`);
  }
  const hfSha = entry.lfs && entry.lfs.oid ? entry.lfs.oid : null;
  if (hfSha !== model.sha256) {
    issues.push(`sha256 mismatch (catalog ${model.sha256}, HF ${hfSha})`);
  }
  const hfLicenseTag = (info.tags || []).find((t) => t.startsWith("license:"));
  const hfLicense = hfLicenseTag ? hfLicenseTag.replace(/^license:/, "") : info.cardData?.license ?? null;
  if (hfLicense && hfLicense !== model.license) {
    issues.push(`license mismatch (catalog ${model.license}, HF ${hfLicense})`);
  }

  return {
    file,
    ok: issues.length === 0,
    detail: issues.length === 0 ? `OK (${model.fileBytes} bytes, ${model.license})` : issues.join("; "),
  };
}

const files = fs.readdirSync(catalogDir).filter((f) => f.endsWith(".json")).sort();
let failures = 0;

for (const file of files) {
  const result = await checkModel(file);
  console.log(`${result.ok ? "OK   " : "DRIFT"} ${result.file}: ${result.detail}`);
  if (!result.ok) failures++;
}

if (failures > 0) {
  console.error(`Detected ${failures} catalog drift issue(s). Catalog files were not modified.`);
  process.exit(1);
}
console.log(`All ${files.length} catalog model files match Hugging Face metadata.`);
