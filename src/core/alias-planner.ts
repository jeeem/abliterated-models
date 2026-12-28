import { ModelEntry } from "./schema";

export interface AliasMigrationStep {
  from: string;
  to: string;
  command: string;
  reason: string;
}

export interface AliasMigrationPlan {
  steps: AliasMigrationStep[];
  tidy: boolean;
  summary: string;
}

function stripLatest(name: string): string {
  return name.endsWith(":latest") ? name.slice(0, -7) : name;
}

/**
 * Identifies legacy or non-canonical local Ollama aliases and builds zero-redownload cp/rm rename steps.
 */
export function planAliasMigration(
  installedNames: string[],
  catalog: ModelEntry[]
): AliasMigrationPlan {
  const normalizedExisting = new Set(installedNames.map((n) => stripLatest(n).toLowerCase()));
  const steps: AliasMigrationStep[] = [];

  for (const rawName of installedNames) {
    const clean = stripLatest(rawName);
    const lower = clean.toLowerCase();

    for (const model of catalog) {
      const canonical = model.contextAlias;
      const canonicalLower = canonical.toLowerCase();

      // Already canonical
      if (lower === canonicalLower) break;

      // Matches base id or legacy alias missing -32k suffix (e.g. "qwen3.5-9b-heretic" vs "qwen3.5-9b-heretic-32k")
      const baseWithoutCtx = canonicalLower.replace(/-(32k|16k|8k)$/, "");
      if (lower === baseWithoutCtx || lower === model.id.toLowerCase()) {
        if (!normalizedExisting.has(canonicalLower)) {
          steps.push({
            from: rawName,
            to: canonical,
            command: `ollama cp ${rawName} ${canonical} && ollama rm ${rawName}`,
            reason: `Standardizes legacy alias "${rawName}" to canonical "${canonical}" without re-downloading.`,
          });
          normalizedExisting.add(canonicalLower);
        }
        break;
      }
    }
  }

  const tidy = steps.length === 0;
  const summary = tidy
    ? "All installed local aliases already follow canonical naming."
    : `Found ${steps.length} legacy alias${steps.length === 1 ? "" : "es"} that can be renamed without re-downloading.`;

  return { steps, tidy, summary };
}
