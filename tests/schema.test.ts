import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { describe, it } from "node:test";
import {
  loadCatalogFromDir,
  loadComputersFromDir,
  loadPickCasesFromDir,
  validateComputerProfile,
  validateModelEntry,
  validatePickTestCase,
} from "../src/core/schema";

const repoRoot = path.resolve(__dirname, "..", "..");
const modelsDir = path.join(repoRoot, "catalog", "models");
const computersDir = path.join(repoRoot, "test-cases", "computers");
const picksDir = path.join(repoRoot, "test-cases", "picks");

describe("catalog and test-case schemas", () => {
  it("validates every model file in catalog/models/", () => {
    const files = fs.readdirSync(modelsDir).filter((f) => f.endsWith(".json"));
    assert.ok(files.length >= 5, "Expected at least 5 model catalog files");

    const models = loadCatalogFromDir(modelsDir);
    const ids = new Set<string>();
    for (const model of models) {
      assert.equal(ids.has(model.id), false, `Duplicate model id: ${model.id}`);
      ids.add(model.id);
    }
  });

  it("validates every computer profile in test-cases/computers/", () => {
    const files = fs.readdirSync(computersDir).filter((f) => f.endsWith(".json"));
    assert.ok(files.length >= 10, "Expected at least 10 computer profiles");

    const computers = loadComputersFromDir(computersDir);
    const ids = new Set<string>();
    for (const comp of computers) {
      assert.equal(ids.has(comp.id), false, `Duplicate computer id: ${comp.id}`);
      ids.add(comp.id);
    }
  });

  it("validates every pick test case in test-cases/picks/", () => {
    const computers = new Set(loadComputersFromDir(computersDir).map((c) => c.id));
    const models = new Set(loadCatalogFromDir(modelsDir).map((m) => m.id));
    const picks = loadPickCasesFromDir(picksDir);

    assert.equal(picks.length, computers.size, "Every computer should have a pick test case");

    for (const pickCase of picks) {
      assert.ok(computers.has(pickCase.computerId), `Unknown computerId: ${pickCase.computerId}`);
      if (pickCase.expectedBestModelId !== null) {
        assert.ok(
          models.has(pickCase.expectedBestModelId),
          `Unknown expectedBestModelId: ${pickCase.expectedBestModelId}`
        );
      }
      for (const modelId of Object.keys(pickCase.expectedRatings)) {
        assert.ok(models.has(modelId), `Unknown modelId in expectedRatings: ${modelId}`);
      }
    }
  });

  it("rejects invalid model, computer, and pick payloads", () => {
    assert.ok(validateModelEntry({}).length > 0);
    assert.ok(validateComputerProfile({ id: "BAD ID" }).length > 0);
    assert.ok(validatePickTestCase({ computerId: "x", targetContext: -1 }).length > 0);
  });
});
