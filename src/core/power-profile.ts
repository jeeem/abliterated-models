import { NormalizedMachine } from "./machine";

export type PowerMode = "plugged-in" | "battery-saver" | "quiet-fan";

export interface PowerProfileRecommendation {
  mode: PowerMode;
  numCtx: number;
  keepAlive: string;
  think: boolean;
  threadRatio: number;
  summary: string;
}

/**
 * Recommends thermal and battery-friendly Ollama runtime settings without cluttering 1-click defaults.
 */
export function recommendPowerProfile(
  machine: NormalizedMachine,
  mode: PowerMode,
  baseContextTokens = 32768
): PowerProfileRecommendation {
  const safeBase = Math.max(8192, Math.min(32768, baseContextTokens));
  const isCpuOnly = machine.gpu.vendor === "none";

  if (mode === "plugged-in") {
    return {
      mode,
      numCtx: safeBase,
      keepAlive: "10m",
      think: !isCpuOnly,
      threadRatio: 1.0,
      summary: "Full speed profile: keeps model warm for 10 minutes with full context.",
    };
  }

  if (mode === "battery-saver") {
    const numCtx = Math.min(safeBase, 16384);
    return {
      mode,
      numCtx,
      keepAlive: "2m",
      think: false,
      threadRatio: 0.5,
      summary: "Battery-saver profile: unloads after 2 minutes, disables thinking tokens, and caps context at 16K.",
    };
  }

  // quiet-fan
  const numCtx = Math.min(safeBase, isCpuOnly ? 8192 : 16384);
  return {
    mode,
    numCtx,
    keepAlive: "5m",
    think: false,
    threadRatio: 0.5,
    summary: "Quiet-fan profile: halves CPU thread load and turns off thinking tokens to keep fans calm.",
  };
}
