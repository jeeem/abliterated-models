import { ModelEntry } from "./schema";

export type CapabilityBadge =
  | "tool-calling"
  | "long-context-32k"
  | "abliterated"
  | "verified-coding"
  | "compact-under-6gb"
  | "high-capacity";

export interface ModelCapabilityProfile {
  modelId: string;
  badges: CapabilityBadge[];
  labels: string[];
}

const BADGE_LABELS: Record<CapabilityBadge, string> = {
  "tool-calling": "Tool calling",
  "long-context-32k": "32K context",
  abliterated: "Abliterated",
  "verified-coding": "Verified coding",
  "compact-under-6gb": "Compact (<6 GB)",
  "high-capacity": "High capacity (20B+)",
};

/**
 * Derives deterministic capability badges for any catalog model entry.
 */
export function deriveModelCapabilities(model: ModelEntry): ModelCapabilityProfile {
  const badges: CapabilityBadge[] = [];

  if (model.supportsTools) badges.push("tool-calling");
  if (model.recommendedContext >= 32768) badges.push("long-context-32k");
  if (model.abliterated) badges.push("abliterated");
  if (model.testResult && (model.testResult.status === "passed" || model.testResult.status === "pilot-passed")) {
    badges.push("verified-coding");
  }
  if (model.fileBytes < 6_000_000_000) badges.push("compact-under-6gb");
  if (model.parametersB >= 20) badges.push("high-capacity");

  return {
    modelId: model.id,
    badges,
    labels: badges.map((b) => BADGE_LABELS[b]),
  };
}

export function filterModelsByCapability(
  models: ModelEntry[],
  required: CapabilityBadge[]
): ModelEntry[] {
  if (required.length === 0) return [...models];
  return models.filter((m) => {
    const profile = deriveModelCapabilities(m);
    return required.every((badge) => profile.badges.includes(badge));
  });
}
