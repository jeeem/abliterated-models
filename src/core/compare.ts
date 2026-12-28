import { DEFAULT_TARGET_CONTEXT, evaluateFit, FitEvaluation } from "./fit";
import { formatGb, NormalizedMachine } from "./machine";
import { compareEvaluations } from "./pick";
import { ModelEntry } from "./schema";

export interface ModelComparison {
  left: FitEvaluation;
  right: FitEvaluation;
  winnerId: string;
  sizeDiffBytes: number;
  memoryDiffBytes: number;
  lines: string[];
}

export function compareTwoModels(
  leftModel: ModelEntry,
  rightModel: ModelEntry,
  machine: NormalizedMachine,
  targetContext: number = DEFAULT_TARGET_CONTEXT
): ModelComparison {
  const left = evaluateFit(machine, leftModel, targetContext);
  const right = evaluateFit(machine, rightModel, targetContext);
  const order = compareEvaluations(left, right, "best-fit");
  const winner = order <= 0 ? left : right;

  const sizeDiffBytes = leftModel.fileBytes - rightModel.fileBytes;
  const memoryDiffBytes = left.requiredCodingMemoryBytes - right.requiredCodingMemoryBytes;

  const sizeLine =
    sizeDiffBytes === 0
      ? "Download size: identical"
      : sizeDiffBytes < 0
        ? `Download size: ${leftModel.name} is ${formatGb(Math.abs(sizeDiffBytes))} smaller`
        : `Download size: ${rightModel.name} is ${formatGb(Math.abs(sizeDiffBytes))} smaller`;

  const memLine =
    memoryDiffBytes === 0
      ? "Coding memory: identical"
      : memoryDiffBytes < 0
        ? `Coding memory: ${leftModel.name} uses ${formatGb(Math.abs(memoryDiffBytes))} less`
        : `Coding memory: ${rightModel.name} uses ${formatGb(Math.abs(memoryDiffBytes))} less`;

  const lines = [
    `Recommended pick: ${winner.model.name} (${winner.rating})`,
    `Ratings: ${leftModel.name} = ${left.rating} | ${rightModel.name} = ${right.rating}`,
    sizeLine,
    memLine,
    `Measured memory: ${leftModel.name} = ${left.memoryIsMeasured ? "yes" : "estimate"} | ${rightModel.name} = ${right.memoryIsMeasured ? "yes" : "estimate"}`,
    `Coding test: ${leftModel.name} = ${leftModel.testResult?.status ?? "untested"} | ${rightModel.name} = ${rightModel.testResult?.status ?? "untested"}`,
  ];

  return {
    left,
    right,
    winnerId: winner.model.id,
    sizeDiffBytes,
    memoryDiffBytes,
    lines,
  };
}
