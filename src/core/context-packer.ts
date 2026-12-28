export type FilePriority = "active" | "imported" | "test" | "reference";

export interface ContextFileCandidate {
  path: string;
  chars: number;
  language?: string;
  priority: FilePriority;
}

export interface PackedFileItem {
  path: string;
  estimatedTokens: number;
  priority: FilePriority;
}

export interface ContextPackResult {
  included: PackedFileItem[];
  dropped: (PackedFileItem & { reason: string })[];
  usedTokens: number;
  maxPromptTokens: number;
  remainingTokens: number;
  activeFileExceededBudget: boolean;
}

const PRIORITY_RANK: Record<FilePriority, number> = {
  active: 0,
  imported: 1,
  test: 2,
  reference: 3,
};

function charsPerTokenForLanguage(lang?: string): number {
  const l = (lang ?? "").toLowerCase();
  if (l === "json" || l === "yaml" || l === "xml") return 3.0;
  if (l === "markdown" || l === "md" || l === "text") return 4.2;
  return 3.6;
}

export function estimateFileTokens(chars: number, language?: string): number {
  const safe = Math.max(0, Math.floor(Number.isFinite(chars) ? chars : 0));
  if (safe === 0) return 0;
  return Math.ceil(safe / charsPerTokenForLanguage(language));
}

/**
 * Greedily packs workspace files into a safe prompt token budget, keeping active and high-priority files first.
 */
export function packFilesIntoBudget(
  files: ContextFileCandidate[],
  maxPromptTokens: number
): ContextPackResult {
  const budget = Math.max(0, Math.floor(Number.isFinite(maxPromptTokens) ? maxPromptTokens : 0));

  const enriched = files.map((f) => ({
    path: f.path,
    priority: f.priority,
    estimatedTokens: estimateFileTokens(f.chars, f.language),
  }));

  enriched.sort(
    (a, b) =>
      PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
      a.estimatedTokens - b.estimatedTokens ||
      a.path.localeCompare(b.path)
  );

  const included: PackedFileItem[] = [];
  const dropped: (PackedFileItem & { reason: string })[] = [];
  let usedTokens = 0;
  let activeFileExceededBudget = false;

  for (const item of enriched) {
    if (usedTokens + item.estimatedTokens <= budget) {
      included.push(item);
      usedTokens += item.estimatedTokens;
    } else {
      if (item.priority === "active" && item.estimatedTokens > budget) {
        activeFileExceededBudget = true;
      }
      dropped.push({
        ...item,
        reason: `Needs ${item.estimatedTokens} tokens, only ${Math.max(0, budget - usedTokens)} left.`,
      });
    }
  }

  return {
    included,
    dropped,
    usedTokens,
    maxPromptTokens: budget,
    remainingTokens: Math.max(0, budget - usedTokens),
    activeFileExceededBudget,
  };
}
