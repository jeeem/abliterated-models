import { formatGb, NormalizedMachine } from "./machine";
import { ModelEntry, Rating } from "./schema";

export type SupportedContextTokens = 8192 | 16384 | 32768;
export type ContextChoice = SupportedContextTokens | "auto";

export const SUPPORTED_CONTEXTS: readonly SupportedContextTokens[] = [32768, 16384, 8192];
export const DEFAULT_TARGET_CONTEXT: SupportedContextTokens = 32768;
export const DISK_HEADROOM_BYTES = 5_000_000_000; // 5 GB free disk headroom beyond model file
export const CODING_MEMORY_MARGIN_BYTES = 500_000_000; // 0.5 GB safety margin
export const CHAT_MEMORY_MARGIN_BYTES = 250_000_000; // 0.25 GB safety margin

/**
 * Grounded in our Step 1 measurement of Huihui-Qwen3.5-9B-abliterated Q4_K_M:
 * fileBytes = 5,627,045,248 (5.63 GB)
 * measured Ollama /api/ps size at num_ctx 32768 = 7,140,739,643 (7.14 GB)
 * KV cache + runtime overhead at 32K = 1,513,694,395 bytes (~0.269x fileBytes).
 * Scaling KV overhead linearly with context gives clean 8K, 16K, and 32K estimates.
 */
export const ESTIMATED_32K_RATIO = 1.27;
export const ESTIMATED_CHAT_RATIO = 1.12;
const BASE_RUNTIME_OVERHEAD_RATIO = 0.09; // model weights + compute buffers before KV cache
const KV_32K_RATIO = ESTIMATED_32K_RATIO - 1 - BASE_RUNTIME_OVERHEAD_RATIO; // ~0.18 at 32K

export interface FitEvaluation {
  model: ModelEntry;
  rating: Rating;
  reason: string;
  targetContext: number;
  requiredCodingMemoryBytes: number;
  requiredChatMemoryBytes: number;
  requiredDiskBytes: number;
  memoryIsMeasured: boolean;
}

export function estimateCodingMemoryBytes(
  model: ModelEntry,
  targetContext: number = DEFAULT_TARGET_CONTEXT
): { bytes: number; measured: boolean } {
  if (
    model.memoryAtTestedContextBytes !== null &&
    model.testedContext !== null &&
    targetContext === model.testedContext
  ) {
    return { bytes: model.memoryAtTestedContextBytes, measured: true };
  }

  if (
    model.memoryAtTestedContextBytes !== null &&
    model.testedContext !== null &&
    targetContext < model.testedContext
  ) {
    // Scale down measured KV overhead proportionally for smaller contexts (16K, 8K).
    const baseWeightsAndBuffers = Math.ceil(model.fileBytes * (1 + BASE_RUNTIME_OVERHEAD_RATIO));
    const measuredKv = Math.max(0, model.memoryAtTestedContextBytes - baseWeightsAndBuffers);
    const scaled = baseWeightsAndBuffers + Math.ceil(measuredKv * (targetContext / model.testedContext));
    return { bytes: Math.min(model.memoryAtTestedContextBytes, scaled), measured: false };
  }

  const contextScale = targetContext / DEFAULT_TARGET_CONTEXT;
  const totalRatio = 1 + BASE_RUNTIME_OVERHEAD_RATIO + KV_32K_RATIO * contextScale;
  return { bytes: Math.ceil(model.fileBytes * totalRatio), measured: false };
}

/**
 * Picks the highest context size (32K -> 16K -> 8K) where this model rates
 * works-for-coding on the given machine. Returns null if it does not fit even at 8K.
 */
export function pickBestContextForModel(
  machine: NormalizedMachine,
  model: ModelEntry
): SupportedContextTokens | null {
  for (const ctx of SUPPORTED_CONTEXTS) {
    const ev = evaluateFit(machine, model, ctx);
    if (ev.rating === "works-for-coding") {
      return ctx;
    }
  }
  return null;
}

export function evaluateFit(
  machine: NormalizedMachine,
  model: ModelEntry,
  targetContext: number = DEFAULT_TARGET_CONTEXT
): FitEvaluation {
  const { bytes: baseCodingBytes, measured } = estimateCodingMemoryBytes(model, targetContext);
  const requiredCodingMemoryBytes = baseCodingBytes + CODING_MEMORY_MARGIN_BYTES;
  const requiredChatMemoryBytes =
    Math.ceil(model.fileBytes * ESTIMATED_CHAT_RATIO) + CHAT_MEMORY_MARGIN_BYTES;
  const requiredDiskBytes = model.fileBytes + DISK_HEADROOM_BYTES;

  if (machine.freeDiskBytes < requiredDiskBytes) {
    return {
      model,
      rating: "too-big",
      targetContext,
      reason: `Needs ${formatGb(requiredDiskBytes)} free disk (${formatGb(model.fileBytes)} download plus 5.0 GB headroom), but only ${formatGb(machine.freeDiskBytes)} is free.`,
      requiredCodingMemoryBytes,
      requiredChatMemoryBytes,
      requiredDiskBytes,
      memoryIsMeasured: measured,
    };
  }

  if (machine.usableMemoryBytes < requiredChatMemoryBytes) {
    return {
      model,
      rating: "too-big",
      targetContext,
      reason: `Needs about ${formatGb(requiredChatMemoryBytes)} of memory to load, but this machine has ${formatGb(machine.usableMemoryBytes)} usable.`,
      requiredCodingMemoryBytes,
      requiredChatMemoryBytes,
      requiredDiskBytes,
      memoryIsMeasured: measured,
    };
  }

  if (machine.usableMemoryBytes < requiredCodingMemoryBytes) {
    const label = measured ? "measured" : "estimated";
    return {
      model,
      rating: "chat-only",
      targetContext,
      reason: `Fits for short chats, but ${Math.round(targetContext / 1024)}K coding context needs ${formatGb(requiredCodingMemoryBytes)} (${label}, including 0.5 GB margin) and this machine has ${formatGb(machine.usableMemoryBytes)} usable.`,
      requiredCodingMemoryBytes,
      requiredChatMemoryBytes,
      requiredDiskBytes,
      memoryIsMeasured: measured,
    };
  }

  if (!model.supportsTools) {
    return {
      model,
      rating: "chat-only",
      targetContext,
      reason: "Fits in memory, but this model does not advertise tool calling for VS Code coding.",
      requiredCodingMemoryBytes,
      requiredChatMemoryBytes,
      requiredDiskBytes,
      memoryIsMeasured: measured,
    };
  }

  if (model.testResult?.status === "failed") {
    return {
      model,
      rating: "chat-only",
      targetContext,
      reason: "Fits in memory, but this model failed the coding tool-call check.",
      requiredCodingMemoryBytes,
      requiredChatMemoryBytes,
      requiredDiskBytes,
      memoryIsMeasured: measured,
    };
  }

  const ctxLabel = `${Math.round(targetContext / 1024)}K`;
  const memNote = measured
    ? `Measured ${formatGb(baseCodingBytes)} at ${ctxLabel} context`
    : `Estimated ${formatGb(baseCodingBytes)} at ${ctxLabel} context`;

  const testNote =
    model.testResult?.status === "passed"
      ? `passed ${model.testResult.tasksPassed}/${model.testResult.tasksRun} coding tasks`
      : model.testResult?.status === "pilot-passed"
        ? `passed pilot coding task (${model.testResult.validToolCalls}/${model.testResult.totalToolCalls} valid tool calls)`
        : "untested on coding tasks";

  return {
    model,
    rating: "works-for-coding",
    targetContext,
    reason: `Fits with room to spare (${memNote}; ${testNote}).`,
    requiredCodingMemoryBytes,
    requiredChatMemoryBytes,
    requiredDiskBytes,
    memoryIsMeasured: measured,
  };
}
