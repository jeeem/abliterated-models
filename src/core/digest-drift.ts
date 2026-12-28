import { ModelEntry } from "./schema";

export interface InstalledTagSummary {
  name: string;
  size: number;
  digest: string;
  quantization?: string;
  parameterSize?: string;
}

export type DriftKind = "ok" | "quant-mismatch" | "size-drift" | "missing-digest";

export interface ModelDriftItem {
  tagName: string;
  catalogModelId: string;
  kind: DriftKind;
  detail: string;
}

export interface DriftReport {
  checkedCount: number;
  driftedCount: number;
  items: ModelDriftItem[];
}

export function detectInstalledDrift(
  installedTags: readonly InstalledTagSummary[],
  catalogModels: readonly ModelEntry[]
): DriftReport {
  const byAlias = new Map<string, ModelEntry>();
  const byTag = new Map<string, ModelEntry>();
  for (const m of catalogModels) {
    byAlias.set(m.contextAlias, m);
    byTag.set(m.ollamaTag, m);
  }

  const items: ModelDriftItem[] = [];

  for (const tag of installedTags) {
    const baseName = tag.name.endsWith(":latest") ? tag.name.slice(0, -7) : tag.name;
    const matched = byAlias.get(tag.name) ?? byAlias.get(baseName) ?? byTag.get(tag.name);
    if (!matched) continue;

    if (!tag.digest || tag.digest.trim().length < 8) {
      items.push({
        tagName: tag.name,
        catalogModelId: matched.id,
        kind: "missing-digest",
        detail: "Installed tag has an empty or short digest. Re-pulling is recommended.",
      });
      continue;
    }

    if (
      tag.quantization &&
      matched.quantization &&
      tag.quantization.toUpperCase() !== matched.quantization.toUpperCase()
    ) {
      items.push({
        tagName: tag.name,
        catalogModelId: matched.id,
        kind: "quant-mismatch",
        detail: `Installed quantization is ${tag.quantization}, expected ${matched.quantization}.`,
      });
      continue;
    }

    if (tag.size > 0 && matched.fileBytes > 0) {
      const ratio = Math.abs(tag.size - matched.fileBytes) / matched.fileBytes;
      if (ratio > 0.25) {
        items.push({
          tagName: tag.name,
          catalogModelId: matched.id,
          kind: "size-drift",
          detail: `Installed size differs by ${Math.round(ratio * 100)}% from catalog expectation.`,
        });
        continue;
      }
    }

    items.push({
      tagName: tag.name,
      catalogModelId: matched.id,
      kind: "ok",
      detail: "Matches catalog quantization and size.",
    });
  }

  const driftedCount = items.filter((i) => i.kind !== "ok").length;
  return {
    checkedCount: items.length,
    driftedCount,
    items,
  };
}
