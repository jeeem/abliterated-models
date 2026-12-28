import { ModelEntry } from "./schema";

export type CodingTaskKind = "quick-edit" | "refactor" | "test-gen" | "explain" | "commit-msg";

export interface InstalledModelInfo {
  name: string;
  sizeBytes?: number;
}

export interface TaskRouteDecision {
  taskKind: CodingTaskKind;
  selectedModelName: string | null;
  matchedCatalogId: string | null;
  reason: string;
}

function matchCatalog(installedName: string, catalog: ModelEntry[]): ModelEntry | null {
  const clean = installedName.replace(/:latest$/, "").toLowerCase();
  for (const m of catalog) {
    if (
      m.contextAlias.toLowerCase() === clean ||
      m.ollamaTag.toLowerCase() === clean ||
      clean.startsWith(m.contextAlias.toLowerCase() + "-") ||
      clean === m.id.toLowerCase()
    ) {
      return m;
    }
  }
  return null;
}

/**
 * Recommends the best installed local model for a given coding task kind.
 */
export function routeCodingTask(
  taskKind: CodingTaskKind,
  installed: InstalledModelInfo[],
  catalog: ModelEntry[]
): TaskRouteDecision {
  if (installed.length === 0) {
    return {
      taskKind,
      selectedModelName: null,
      matchedCatalogId: null,
      reason: "No local Ollama models are installed yet. Run 1-Click Install first.",
    };
  }

  const preferFast = taskKind === "commit-msg" || taskKind === "quick-edit";
  const needsTools = taskKind === "refactor" || taskKind === "test-gen" || taskKind === "quick-edit";

  const scored = installed.map((item) => {
    const cat = matchCatalog(item.name, catalog);
    const paramsB = cat ? cat.parametersB : item.sizeBytes ? Math.max(1, item.sizeBytes / 650_000_000) : 7;
    const hasTools = cat ? cat.supportsTools : true;
    const verified = cat?.testResult?.status === "passed" || cat?.testResult?.status === "pilot-passed";

    let score = 0;
    if (needsTools && hasTools) score += 40;
    if (needsTools && !hasTools) score -= 50;
    if (verified) score += 20;

    if (preferFast) {
      // Smaller models win for snappy edits/commit messages
      score += Math.max(0, 30 - paramsB * 1.5);
    } else {
      // Larger models win for deep refactors, test generation, and explanations
      score += Math.min(35, paramsB * 1.8);
    }

    return { item, cat, paramsB, score };
  });

  scored.sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name));
  const best = scored[0]!;

  const reason = preferFast
    ? `Picked ${best.item.name} for fast ${taskKind} responses.`
    : `Picked ${best.item.name} for higher reasoning capacity on ${taskKind}.`;

  return {
    taskKind,
    selectedModelName: best.item.name,
    matchedCatalogId: best.cat?.id ?? null,
    reason,
  };
}
