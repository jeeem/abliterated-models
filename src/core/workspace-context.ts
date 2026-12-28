import { SupportedContextTokens } from "./fit";

export interface WorkspaceStats {
  fileCount: number;
  largestFileBytes: number;
}

export interface WorkspaceContextRecommendation {
  recommendedContext: SupportedContextTokens;
  reason: string;
}

/**
 * Recommends 8K, 16K, or 32K coding context based on open workspace size,
 * capped by what the user's machine can actually run.
 */
export function recommendContextForWorkspace(
  stats: WorkspaceStats,
  machineMaxContext: SupportedContextTokens = 32768
): WorkspaceContextRecommendation {
  const files = Math.max(0, Math.floor(stats.fileCount));
  const largest = Math.max(0, Math.floor(stats.largestFileBytes));

  let desired: SupportedContextTokens;
  let sizeNote: string;

  if (files <= 10 && largest < 25_000) {
    desired = 8192;
    sizeNote = `Small workspace (${files} files): 8K context keeps responses fast.`;
  } else if (files <= 150 && largest < 80_000) {
    desired = 16384;
    sizeNote = `Medium workspace (${files} files): 16K context balances speed and multi-file edits.`;
  } else {
    desired = 32768;
    sizeNote = `Larger workspace (${files} files): 32K context fits multi-file coding prompts.`;
  }

  const capped = (Math.min(desired, machineMaxContext) as SupportedContextTokens);
  if (capped < desired) {
    return {
      recommendedContext: capped,
      reason: `${sizeNote} Capped to ${Math.round(capped / 1024)}K to fit available memory.`,
    };
  }

  return {
    recommendedContext: capped,
    reason: sizeNote,
  };
}
