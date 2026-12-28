import * as assert from "node:assert/strict";
import * as path from "node:path";
import { describe, it } from "node:test";
import { evaluateFit } from "../src/core/fit";
import { normalizeMachine } from "../src/core/machine";
import { pickModels } from "../src/core/pick";
import {
  ComputerProfile,
  loadCatalogFromDir,
  loadComputersFromDir,
  loadPickCasesFromDir,
  Rating,
} from "../src/core/schema";

const repoRoot = path.resolve(__dirname, "..", "..");
const models = loadCatalogFromDir(path.join(repoRoot, "catalog", "models"));
const computers = loadComputersFromDir(path.join(repoRoot, "test-cases", "computers"));
const pickCases = loadPickCasesFromDir(path.join(repoRoot, "test-cases", "picks"));

const RATING_SCORE: Record<Rating, number> = {
  "too-big": 0,
  "chat-only": 1,
  "works-for-coding": 2,
};

describe("hardware fit and model picking", () => {
  for (const pickCase of pickCases) {
    it(`matches expected ratings and default pick for ${pickCase.computerId}`, () => {
      const profile = computers.find((c) => c.id === pickCase.computerId);
      assert.ok(profile, `Missing computer profile ${pickCase.computerId}`);

      const machine = normalizeMachine(profile);
      const result = pickModels(machine, models, pickCase.targetContext as 8192 | 16384 | 32768);

      assert.equal(
        result.recommended?.model.id ?? null,
        pickCase.expectedBestModelId,
        `Wrong default pick for ${pickCase.computerId}`
      );

      for (const [modelId, expectedRating] of Object.entries(pickCase.expectedRatings)) {
        const found = result.ranked.find((ev) => ev.model.id === modelId);
        assert.ok(found, `Missing evaluation for ${modelId}`);
        assert.equal(
          found.rating,
          expectedRating,
          `Wrong rating for ${modelId} on ${pickCase.computerId}: ${found.reason}`
        );
      }
    });
  }

  it("is monotonic: a bigger computer of the same type never gets a worse rating", () => {
    const ramSteps = [4, 8, 10, 12, 16, 24, 32, 64].map((gb) => gb * 1_000_000_000);
    const diskSteps = [5, 9, 12, 30, 100].map((gb) => gb * 1_000_000_000);

    const archetypes: Array<Omit<ComputerProfile, "totalRamBytes" | "freeDiskBytes">> = [
      {
        id: "apple-silicon",
        label: "Apple Silicon",
        os: "macos",
        arch: "arm64",
        gpu: { vendor: "apple", name: "Apple Silicon", vramBytes: null, unifiedMemory: true },
      },
      {
        id: "linux-cpu",
        label: "Linux CPU",
        os: "linux",
        arch: "x64",
        gpu: { vendor: "none", name: "No GPU", vramBytes: null, unifiedMemory: false },
      },
      {
        id: "windows-nvidia",
        label: "Windows NVIDIA",
        os: "windows",
        arch: "x64",
        gpu: { vendor: "nvidia", name: "RTX", vramBytes: 12_000_000_000, unifiedMemory: false },
      },
    ];

    for (const base of archetypes) {
      for (const disk of diskSteps) {
        const prevScores = new Map<string, number>();
        for (const ram of ramSteps) {
          const machine = normalizeMachine({
            ...base,
            totalRamBytes: ram,
            freeDiskBytes: disk,
            gpu: base.gpu.unifiedMemory ? { ...base.gpu, vramBytes: ram } : base.gpu,
          });
          for (const model of models) {
            const score = RATING_SCORE[evaluateFit(machine, model, 32768).rating];
            const prev = prevScores.get(model.id);
            if (prev !== undefined) {
              assert.ok(
                score >= prev,
                `Monotonicity violation on ${base.id} at ${ram / 1e9} GB RAM / ${disk / 1e9} GB disk for ${model.id}`
              );
            }
            prevScores.set(model.id, score);
          }
        }
      }
    }
  });
});
