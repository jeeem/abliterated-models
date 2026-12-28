import { NormalizedMachine } from "./machine";
import { ModelEntry } from "./schema";

export type RuntimeMode = "coding" | "chat";

export interface RuntimeParamsRecommendation {
  keepAlive: string;
  numCtx: number;
  numBatch: number;
  temperature: number;
  repeatPenalty: number;
  rationale: string;
}

const GB = 1_000_000_000;

export function recommendRuntimeParams(
  machine: NormalizedMachine,
  model: ModelEntry,
  mode: RuntimeMode = "coding"
): RuntimeParamsRecommendation {
  const usableGb = machine.usableMemoryBytes / GB;
  const isCpuOnly = machine.gpu.vendor === "none";

  let keepAlive = "10m";
  if (usableGb <= 11) {
    keepAlive = "2m";
  } else if (usableGb <= 18) {
    keepAlive = "5m";
  } else if (usableGb >= 28) {
    keepAlive = "30m";
  }

  let numCtx = Math.min(model.recommendedContext, 32768);
  if (usableGb < 8) {
    numCtx = Math.min(numCtx, 8192);
  } else if (usableGb < 12) {
    numCtx = Math.min(numCtx, 16384);
  }

  const numBatch = isCpuOnly ? 128 : usableGb >= 24 ? 512 : 256;
  const temperature = mode === "coding" ? 0.15 : 0.6;
  const repeatPenalty = mode === "coding" ? 1.08 : 1.05;

  const rationale = isCpuOnly
    ? `CPU mode: keep_alive ${keepAlive} and num_batch ${numBatch} keep the desktop responsive.`
    : `${usableGb.toFixed(1)} GB usable memory: keep_alive ${keepAlive}, num_batch ${numBatch}, temperature ${temperature} for ${mode}.`;

  return {
    keepAlive,
    numCtx,
    numBatch,
    temperature,
    repeatPenalty,
    rationale,
  };
}
