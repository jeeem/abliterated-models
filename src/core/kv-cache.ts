import { formatGb } from "./machine";

export type KvCacheType = "f16" | "q8_0" | "q4_0";

export interface KvCacheEstimate {
  kvType: KvCacheType;
  parametersB: number;
  contextTokens: number;
  estimatedBytes: number;
  estimatedGbLabel: string;
  savingsVsF16Bytes: number;
  savingsVsF16Label: string;
  recallRisk: "none" | "low" | "moderate";
  note: string;
}

const BYTES_PER_ELEMENT: Record<KvCacheType, number> = {
  f16: 2,
  q8_0: 1.06,
  q4_0: 0.56,
};

/**
 * Estimates KV-cache RAM/VRAM bytes for modern GQA transformer models.
 * Monotonicity guarantee: q4_0 < q8_0 < f16 for any positive params and context.
 */
export function estimateKvCacheBytes(
  parametersB: number,
  contextTokens: number,
  kvType: KvCacheType = "f16"
): KvCacheEstimate {
  const safeParams = Math.max(0.5, Number.isFinite(parametersB) ? parametersB : 4);
  const safeCtx = Math.max(1024, Math.floor(Number.isFinite(contextTokens) ? contextTokens : 8192));

  // Modern GQA models (Qwen/Llama style) use ~40-60 KB per token per ~8B params at f16.
  // Scaling factor: 24_000 elements per token per sqrt(paramsB) gives realistic ~0.8-2.2 GB at 32K f16.
  const baseElementsPerToken = 24_000 * Math.sqrt(safeParams);
  const f16Bytes = Math.round(baseElementsPerToken * safeCtx * BYTES_PER_ELEMENT.f16);
  const estimatedBytes = Math.round(baseElementsPerToken * safeCtx * BYTES_PER_ELEMENT[kvType]);
  const savingsVsF16Bytes = Math.max(0, f16Bytes - estimatedBytes);

  const recallRisk: "none" | "low" | "moderate" =
    kvType === "f16" ? "none" : kvType === "q8_0" ? "low" : "moderate";

  const note =
    kvType === "f16"
      ? "Full precision KV-cache with highest long-context accuracy."
      : kvType === "q8_0"
        ? "Recommended memory saver when OLLAMA_FLASH_ATTENTION=1 is enabled; minimal recall impact."
        : "Aggressive KV-cache compression; useful on tight memory but may slightly soften 32K recall.";

  return {
    kvType,
    parametersB: safeParams,
    contextTokens: safeCtx,
    estimatedBytes,
    estimatedGbLabel: formatGb(estimatedBytes),
    savingsVsF16Bytes,
    savingsVsF16Label: formatGb(savingsVsF16Bytes),
    recallRisk,
    note,
  };
}

export function canQuantizedKvRescueContext(
  modelMemoryBytes: number,
  usableMemoryBytes: number,
  parametersB: number,
  contextTokens: number
): { rescued: boolean; recommendedKvType: KvCacheType; savedBytes: number; reason: string } {
  if (modelMemoryBytes <= usableMemoryBytes) {
    return {
      rescued: false,
      recommendedKvType: "f16",
      savedBytes: 0,
      reason: "Model already fits in usable memory with default f16 KV-cache.",
    };
  }
  const q8 = estimateKvCacheBytes(parametersB, contextTokens, "q8_0");
  if (modelMemoryBytes - q8.savingsVsF16Bytes <= usableMemoryBytes) {
    return {
      rescued: true,
      recommendedKvType: "q8_0",
      savedBytes: q8.savingsVsF16Bytes,
      reason: `Enabling OLLAMA_KV_CACHE_TYPE=q8_0 saves ~${q8.savingsVsF16Label} and brings this context under your memory limit.`,
    };
  }
  const q4 = estimateKvCacheBytes(parametersB, contextTokens, "q4_0");
  if (modelMemoryBytes - q4.savingsVsF16Bytes <= usableMemoryBytes) {
    return {
      rescued: true,
      recommendedKvType: "q4_0",
      savedBytes: q4.savingsVsF16Bytes,
      reason: `Enabling OLLAMA_KV_CACHE_TYPE=q4_0 saves ~${q4.savingsVsF16Label} and fits this context on tight memory.`,
    };
  }
  return {
    rescued: false,
    recommendedKvType: "q8_0",
    savedBytes: q8.savingsVsF16Bytes,
    reason: "Even with quantized KV-cache, this context exceeds usable memory. Try 16K or 8K context.",
  };
}
