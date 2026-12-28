export type LicenseTier = "permissive" | "community-notice" | "review-needed";

export interface LicenseClassification {
  raw: string;
  tier: LicenseTier;
  commercialFriendly: boolean;
  summary: string;
}

/**
 * Classifies a model's declared license string into plain-English informational tiers.
 */
export function classifyModelLicense(license: string): LicenseClassification {
  const raw = (license ?? "").trim();
  const lower = raw.toLowerCase();

  if (!raw) {
    return {
      raw,
      tier: "review-needed",
      commercialFriendly: false,
      summary: "License not specified. Review upstream model card before commercial use.",
    };
  }

  if (
    lower === "apache-2.0" ||
    lower === "apache 2.0" ||
    lower === "mit" ||
    lower === "bsd-3-clause" ||
    lower === "bsd-2-clause" ||
    lower === "isc"
  ) {
    return {
      raw,
      tier: "permissive",
      commercialFriendly: true,
      summary: `${raw} is a permissive open-source license suitable for personal and commercial coding.`,
    };
  }

  if (
    lower.includes("qwen") ||
    lower.includes("llama") ||
    lower.includes("gemma") ||
    lower.includes("mistral") ||
    lower.includes("openrail")
  ) {
    return {
      raw,
      tier: "community-notice",
      commercialFriendly: true,
      summary: `${raw} allows most local coding uses but carries attribution or threshold terms; check model card for enterprise limits.`,
    };
  }

  return {
    raw,
    tier: "review-needed",
    commercialFriendly: false,
    summary: `${raw} is a custom or non-standard license. Review terms on Hugging Face before team deployment.`,
  };
}
