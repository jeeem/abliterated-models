import { ModelEntry } from "./schema";

export interface OrphanReport {
  staleTrackedNames: string[];
  orphanedContextCopies: string[];
  hasIssues: boolean;
  summary: string;
}

/**
 * Finds extension-tracked model names that no longer exist in Ollama (stale state)
 * and extension-created context copies whose base catalog model is no longer installed.
 */
export function findOrphanManagedModels(
  installedByUs: ReadonlySet<string>,
  currentOllamaTags: ReadonlySet<string>,
  catalog: ModelEntry[]
): OrphanReport {
  const normalizedTags = new Set<string>();
  for (const t of currentOllamaTags) {
    normalizedTags.add(t);
    normalizedTags.add(t.replace(/:latest$/, ""));
  }

  const staleTrackedNames: string[] = [];
  for (const tracked of installedByUs) {
    const clean = tracked.replace(/:latest$/, "");
    if (!normalizedTags.has(tracked) && !normalizedTags.has(clean)) {
      staleTrackedNames.push(tracked);
    }
  }

  const orphanedContextCopies: string[] = [];
  for (const m of catalog) {
    const aliasPresent =
      normalizedTags.has(m.contextAlias) &&
      (installedByUs.has(m.contextAlias) || installedByUs.has(`${m.contextAlias}:latest`));
    const basePresent = normalizedTags.has(m.ollamaTag);
    if (aliasPresent && !basePresent) {
      orphanedContextCopies.push(m.contextAlias);
    }
  }

  staleTrackedNames.sort();
  orphanedContextCopies.sort();

  const hasIssues = staleTrackedNames.length > 0 || orphanedContextCopies.length > 0;
  const parts: string[] = [];
  if (staleTrackedNames.length > 0) {
    parts.push(`${staleTrackedNames.length} stale tracked entry(s)`);
  }
  if (orphanedContextCopies.length > 0) {
    parts.push(`${orphanedContextCopies.length} context copy(s) without base tag`);
  }

  return {
    staleTrackedNames,
    orphanedContextCopies,
    hasIssues,
    summary: hasIssues ? `Found ${parts.join(" and ")}.` : "No stale or orphaned managed models.",
  };
}
