import { formatGb } from "./machine";

export type KnownQuant = "Q2_K" | "Q3_K_M" | "Q4_0" | "IQ4_XS" | "Q4_K_M" | "Q5_K_M" | "Q6_K" | "Q8_0";

interface QuantSpec {
  bitsPerWeight: number;
  qualityTier: "low" | "fair" | "sweet-spot" | "high" | "near-lossless";
  toolCallNote: string;
}

const QUANT_TABLE: Record<KnownQuant, QuantSpec> = {
  Q2_K: {
    bitsPerWeight: 2.6,
    qualityTier: "low",
    toolCallNote: "High risk of broken JSON tool calls; avoid for coding if possible.",
  },
  Q3_K_M: {
    bitsPerWeight: 3.4,
    qualityTier: "fair",
    toolCallNote: "Noticeable coding quality drop compared to Q4_K_M.",
  },
  IQ4_XS: {
    bitsPerWeight: 4.25,
    qualityTier: "sweet-spot",
    toolCallNote: "Compact 4-bit quantization with solid coding accuracy.",
  },
  Q4_0: {
    bitsPerWeight: 4.5,
    qualityTier: "fair",
    toolCallNote: "Older 4-bit format; Q4_K_M usually preserves better code accuracy.",
  },
  Q4_K_M: {
    bitsPerWeight: 4.85,
    qualityTier: "sweet-spot",
    toolCallNote: "Default coding sweet spot balancing RAM, speed, and tool-call reliability.",
  },
  Q5_K_M: {
    bitsPerWeight: 5.7,
    qualityTier: "high",
    toolCallNote: "Slightly sharper code reasoning for ~18% more memory than Q4_K_M.",
  },
  Q6_K: {
    bitsPerWeight: 6.56,
    qualityTier: "near-lossless",
    toolCallNote: "Near FP16 quality; best for 24GB+ workstations.",
  },
  Q8_0: {
    bitsPerWeight: 8.5,
    qualityTier: "near-lossless",
    toolCallNote: "Reference 8-bit quality at ~1.75x the size of Q4_K_M.",
  },
};

export interface QuantTradeoffResult {
  fromQuant: KnownQuant;
  toQuant: KnownQuant;
  estimatedBytes: number;
  deltaBytes: number;
  sizeRatio: number;
  qualityTier: QuantSpec["qualityTier"];
  note: string;
  summary: string;
}

export function normalizeQuantName(raw: string): KnownQuant | null {
  const upper = (raw ?? "").trim().toUpperCase();
  if (upper in QUANT_TABLE) return upper as KnownQuant;
  return null;
}

export function estimateQuantTradeoff(
  baseFileBytes: number,
  fromQuant: KnownQuant,
  toQuant: KnownQuant
): QuantTradeoffResult {
  const safeBase = Math.max(0, Math.floor(Number.isFinite(baseFileBytes) ? baseFileBytes : 0));
  const fromSpec = QUANT_TABLE[fromQuant];
  const toSpec = QUANT_TABLE[toQuant];
  const sizeRatio = Number((toSpec.bitsPerWeight / fromSpec.bitsPerWeight).toFixed(2));
  const estimatedBytes = Math.round(safeBase * sizeRatio);
  const deltaBytes = estimatedBytes - safeBase;
  const sign = deltaBytes >= 0 ? "+" : "-";
  const summary = `${fromQuant} -> ${toQuant}: ~${formatGb(estimatedBytes)} (${sign}${formatGb(Math.abs(deltaBytes))}, ${toSpec.qualityTier}).`;

  return {
    fromQuant,
    toQuant,
    estimatedBytes,
    deltaBytes,
    sizeRatio,
    qualityTier: toSpec.qualityTier,
    note: toSpec.toolCallNote,
    summary,
  };
}
