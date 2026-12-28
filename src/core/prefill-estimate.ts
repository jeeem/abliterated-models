import { NormalizedMachine } from "./machine";
import { ModelEntry } from "./schema";

export interface PrefillEstimate {
  promptTokens: number;
  estimatedSeconds: number;
  formattedWait: string;
  warning: string | null;
}

export function formatWaitSeconds(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 1) return "<1s";
  const rounded = Math.round(seconds);
  if (rounded < 60) return `${rounded}s`;
  const mins = Math.floor(rounded / 60);
  const rem = rounded % 60;
  return rem === 0 ? `~${mins}m` : `~${mins}m ${rem}s`;
}

/**
 * Predicts prompt prefill latency in seconds based on model size, hardware class, and prompt length.
 */
export function estimatePrefillLatency(
  model: ModelEntry,
  machine: NormalizedMachine,
  promptTokens: number
): PrefillEstimate {
  const tokens = Math.max(0, Math.floor(Number.isFinite(promptTokens) ? promptTokens : 0));
  const params = Math.max(1, model.parametersB);

  // Baseline prompt-eval tok/s scaled inversely by parameter count
  let baseTokPerSec: number;
  if (machine.gpu.vendor === "nvidia" && machine.usableMemorySource === "dedicated-vram") {
    baseTokPerSec = 4200 / params;
  } else if (machine.gpu.unifiedMemory && machine.gpu.vendor === "apple") {
    baseTokPerSec = 2000 / params;
  } else if (machine.gpu.vendor === "amd" && machine.usableMemorySource === "dedicated-vram") {
    baseTokPerSec = 2600 / params;
  } else {
    // CPU / shared RAM mode
    baseTokPerSec = 320 / params;
  }

  // Mild attention overhead above 16K tokens
  const longContextFactor = tokens > 16384 ? 1 + ((tokens - 16384) / 32768) * 0.35 : 1;
  const estimatedSeconds = tokens === 0 ? 0 : (tokens / Math.max(5, baseTokPerSec)) * longContextFactor;
  const formattedWait = formatWaitSeconds(estimatedSeconds);

  const warning =
    estimatedSeconds >= 30
      ? `Large prompt (${tokens} tokens) may take ${formattedWait} to prefill on this hardware. Consider trimming extra files.`
      : null;

  return {
    promptTokens: tokens,
    estimatedSeconds: Math.round(estimatedSeconds * 10) / 10,
    formattedWait,
    warning,
  };
}
