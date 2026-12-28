import { formatGb } from "./machine";
import { ModelEntry } from "./schema";

export interface CleanupTagInput {
  name: string;
  size: number;
}

export interface CleanupStep {
  modelName: string;
  sizeBytes: number;
  cumulativeFreedBytes: number;
  isCatalogModel: boolean;
  label: string;
}

export interface CleanupPlan {
  targetBytesToFree: number;
  canReachTarget: boolean;
  totalReclaimableBytes: number;
  steps: CleanupStep[];
  summary: string;
}

function normalizeTagName(name: string): string {
  return name.endsWith(":latest") ? name.slice(0, -7) : name;
}

export function buildCleanupPlan(
  installedTags: readonly CleanupTagInput[],
  activeModel: string | null | undefined,
  catalogModels: readonly ModelEntry[],
  targetBytesToFree: number
): CleanupPlan {
  const needed = Math.max(0, Math.floor(Number.isFinite(targetBytesToFree) ? targetBytesToFree : 0));
  const activeNorm = activeModel ? normalizeTagName(activeModel) : null;

  const catalogNames = new Set<string>();
  for (const m of catalogModels) {
    catalogNames.add(normalizeTagName(m.contextAlias));
    catalogNames.add(normalizeTagName(m.ollamaTag));
  }

  const candidates = installedTags
    .filter((t) => {
      if (t.size <= 0) return false;
      const norm = normalizeTagName(t.name);
      if (activeNorm && norm === activeNorm) return false;
      return true;
    })
    .sort((a, b) => b.size - a.size || a.name.localeCompare(b.name));

  const steps: CleanupStep[] = [];
  let cumulative = 0;
  for (const c of candidates) {
    cumulative += c.size;
    const isCatalogModel = catalogNames.has(normalizeTagName(c.name));
    steps.push({
      modelName: c.name,
      sizeBytes: c.size,
      cumulativeFreedBytes: cumulative,
      isCatalogModel,
      label: `Remove ${c.name} (frees ${formatGb(c.size)}, total ${formatGb(cumulative)})`,
    });
    if (needed > 0 && cumulative >= needed) {
      break;
    }
  }

  const totalReclaimableBytes = candidates.reduce((acc, c) => acc + c.size, 0);
  const canReachTarget = needed === 0 || cumulative >= needed;
  const summary =
    needed === 0
      ? "No extra disk space needs to be freed."
      : canReachTarget
        ? `Removing ${steps.length} unused model${steps.length === 1 ? "" : "s"} frees ${formatGb(cumulative)} (target ${formatGb(needed)}).`
        : `Removing all ${candidates.length} unused models frees ${formatGb(totalReclaimableBytes)}, still short of ${formatGb(needed)}.`;

  return {
    targetBytesToFree: needed,
    canReachTarget,
    totalReclaimableBytes,
    steps,
    summary,
  };
}
