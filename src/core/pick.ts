import {
  ContextChoice,
  DEFAULT_TARGET_CONTEXT,
  evaluateFit,
  FitEvaluation,
  pickBestContextForModel,
} from "./fit";
import { NormalizedMachine } from "./machine";
import { ModelEntry, Rating } from "./schema";

export type SortMode = "best-fit" | "smallest-download" | "tested-first";

const RATING_RANK: Record<Rating, number> = {
  "works-for-coding": 0,
  "chat-only": 1,
  "too-big": 2,
};

function testStatusRank(model: ModelEntry): number {
  if (!model.testResult) return 2;
  if (model.testResult.status === "passed") return 0;
  if (model.testResult.status === "pilot-passed") return 1;
  return 3;
}

export interface PickResult {
  recommended: FitEvaluation | null;
  ranked: FitEvaluation[];
}

export function compareEvaluations(
  a: FitEvaluation,
  b: FitEvaluation,
  sortMode: SortMode = "best-fit"
): number {
  if (sortMode === "smallest-download") {
    if (a.model.fileBytes !== b.model.fileBytes) {
      return a.model.fileBytes - b.model.fileBytes;
    }
    return a.model.id.localeCompare(b.model.id);
  }

  if (sortMode === "tested-first") {
    const tDiff = testStatusRank(a.model) - testStatusRank(b.model);
    if (tDiff !== 0) return tDiff;
  }

  const ratingDiff = RATING_RANK[a.rating] - RATING_RANK[b.rating];
  if (ratingDiff !== 0) return ratingDiff;

  const testDiff = testStatusRank(a.model) - testStatusRank(b.model);
  if (testDiff !== 0) return testDiff;

  if (a.model.abliterated !== b.model.abliterated) {
    return a.model.abliterated ? -1 : 1;
  }

  if (a.rating === "too-big") {
    if (a.model.parametersB !== b.model.parametersB) {
      return a.model.parametersB - b.model.parametersB;
    }
  } else {
    if (a.model.parametersB !== b.model.parametersB) {
      return b.model.parametersB - a.model.parametersB;
    }
  }

  return a.model.id.localeCompare(b.model.id);
}

export function pickModels(
  machine: NormalizedMachine,
  models: ModelEntry[],
  contextChoice: ContextChoice = DEFAULT_TARGET_CONTEXT,
  sortMode: SortMode = "best-fit"
): PickResult {
  const ranked = models
    .map((model) => {
      const ctx =
        contextChoice === "auto"
          ? (pickBestContextForModel(machine, model) ?? DEFAULT_TARGET_CONTEXT)
          : contextChoice;
      return evaluateFit(machine, model, ctx);
    })
    .sort((a, b) => compareEvaluations(a, b, sortMode));

  const recommended = ranked.find((item) => item.rating === "works-for-coding") ?? null;
  return { recommended, ranked };
}
