import { NormalizedMachine } from "./machine";

export type SpeedTier = "fast-gpu" | "apple-unified" | "hybrid" | "slow-cpu";

export interface SpeedTierEstimate {
  tier: SpeedTier;
  label: string;
  note: string;
}

export function predictSpeedTier(
  machine: NormalizedMachine,
  requiredCodingMemoryBytes: number
): SpeedTierEstimate {
  if (machine.gpu.unifiedMemory && machine.gpu.vendor === "apple") {
    return {
      tier: "apple-unified",
      label: "Apple Unified GPU",
      note: "Runs on Apple Silicon Metal unified memory.",
    };
  }

  if (
    machine.gpu.vendor !== "none" &&
    machine.gpu.vramBytes !== null &&
    machine.gpu.vramBytes > 0
  ) {
    const usableVram = Math.floor(machine.gpu.vramBytes * 0.9);
    if (requiredCodingMemoryBytes <= usableVram) {
      return {
        tier: "fast-gpu",
        label: "Fast GPU",
        note: "Fits fully inside dedicated GPU VRAM.",
      };
    }
    return {
      tier: "hybrid",
      label: "Hybrid GPU/RAM",
      note: "Spills some layers from VRAM into system RAM.",
    };
  }

  return {
    tier: "slow-cpu",
    label: "Slow CPU",
    note: "No dedicated GPU detected; runs on CPU threads. Turn on Fast coding mode.",
  };
}
