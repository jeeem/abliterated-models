import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { describe, it } from "node:test";

const repoRoot = path.resolve(__dirname, "..", "..");

function checkReadme(readme: string): void {
  const lines = readme.trimEnd().split(/\r?\n/);
  assert.ok(lines.length <= 60, `Expected README.md to stay short (<= 60 lines), got ${lines.length}`);
  assert.ok(readme.includes("## Start coding"), "Expected Start coding section");
  assert.ok(readme.includes("## Safety"), "Expected Safety section");
  assert.ok(readme.includes("(docs/catalog.md)"), "Expected link to docs/catalog.md");
  assert.ok(readme.includes("(docs/settings.md)"), "Expected link to docs/settings.md");
  assert.ok(readme.includes("(docs/common-errors.md)"), "Expected link to docs/common-errors.md");
  assert.equal(/^\s*\|[\s:-]+\|/m.test(readme), false, "README.md should not grow a catalog table");
  assert.equal(/^##\s+Common errors\b/im.test(readme), false, "Long common-errors list belongs in docs/common-errors.md");
  assert.equal(/^##\s+Settings\b/im.test(readme), false, "Full settings list belongs in docs/settings.md");
  const settingMentions = (readme.match(/abliteratedModels\./g) || []).length;
  assert.ok(settingMentions <= 2, `Expected README.md not to list all settings, found ${settingMentions} mentions`);
}

describe("README.md stays a short start page", () => {
  it("keeps only the hook, 3-step start, safety note, and docs/ links", () => {
    const readme = fs.readFileSync(path.join(repoRoot, "README.md"), "utf8");
    checkReadme(readme);
  });

  it("fails if a catalog table, settings list, or common-errors section is added", () => {
    const base = fs.readFileSync(path.join(repoRoot, "README.md"), "utf8");
    assert.throws(() => checkReadme(`${base}\n\n| Model | Size |\n| --- | --- |\n| a | 4GB |\n`));
    assert.throws(() => checkReadme(`${base}\n\n## Settings\n\n- foo\n`));
    assert.throws(() => checkReadme(`${base}\n\n## Common errors\n\n- bar\n`));
  });
});
