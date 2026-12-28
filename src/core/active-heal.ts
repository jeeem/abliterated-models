import { ModelEntry } from "./schema";

export interface ActiveModelReconciliation {
  nextActiveModel: string | null;
  changed: boolean;
  reason: string;
}

/**
 * Heals stale activeModel state if the user deleted that tag outside VS Code.
 */
export function reconcileActiveModel(
  currentActive: string | undefined,
  currentOllamaTags: ReadonlySet<string>,
  catalog: ModelEntry[]
): ActiveModelReconciliation {
  if (!currentActive) {
    return { nextActiveModel: null, changed: false, reason: "No active model set." };
  }

  const normalized = new Set<string>();
  for (const tag of currentOllamaTags) {
    normalized.add(tag);
    normalized.add(tag.replace(/:latest$/, ""));
  }

  const cleanActive = currentActive.replace(/:latest$/, "");
  if (normalized.has(currentActive) || normalized.has(cleanActive)) {
    return { nextActiveModel: currentActive, changed: false, reason: "Active model is present." };
  }

  for (const m of catalog) {
    if (normalized.has(m.contextAlias)) {
      return {
        nextActiveModel: m.contextAlias,
        changed: true,
        reason: `Previous active model "${currentActive}" was removed externally; switched to "${m.contextAlias}".`,
      };
    }
  }

  return {
    nextActiveModel: null,
    changed: true,
    reason: `Previous active model "${currentActive}" was removed externally; cleared active model.`,
  };
}
