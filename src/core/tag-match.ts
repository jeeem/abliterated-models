import { NormalizedMachine } from "./machine";
import { ModelEntry } from "./schema";

export type HeroStatus = "ready" | "needs-context" | "not-installed" | "no-fit";

export interface HeroSelectionResult {
  heroModelId: string | null;
  status: HeroStatus;
  autoDetectedActiveModel: string | null;
}

/**
 * Normalizes an Ollama tag for reliable matching: trims whitespace,
 * lowercases, and strips any trailing ":latest" tag suffix.
 */
export function normalizeOllamaTag(tag: string): string {
  return tag.trim().toLowerCase().replace(/:latest$/, "");
}

/**
 * Builds a normalized lookup set from raw Ollama /api/tags names.
 */
export function buildNormalizedTagSet(tags: Iterable<string>): Set<string> {
  const out = new Set<string>();
  for (const raw of tags) {
    if (!raw) continue;
    const lower = raw.trim().toLowerCase();
    out.add(lower);
    out.add(lower.replace(/:latest$/, ""));
  }
  return out;
}

/**
 * Returns true when the target Ollama tag is present in the normalized tag set,
 * treating "name" and "name:latest" as equivalent and ignoring case differences.
 */
export function hasOllamaTag(normalizedTags: ReadonlySet<string>, target: string): boolean {
  if (!target) return false;
  return normalizedTags.has(normalizeOllamaTag(target));
}

/**
 * Produces a short, friendly device label for the sidebar status line
 * (for example "Apple M2", "NVIDIA RTX 4090", "your Mac", or "your PC").
 */
export function formatShortMachineLabel(machine: Pick<NormalizedMachine, "os" | "gpu">): string {
  const gpuName = machine.gpu?.name?.trim() ?? "";
  if (
    gpuName &&
    !/^(unknown|none|cpu|integrated|generic|default)$/i.test(gpuName)
  ) {
    return gpuName;
  }
  if (machine.os === "macos") return "your Mac";
  if (machine.os === "windows") return "your PC";
  return "this machine";
}

/**
 * Picks which catalog model to feature in the hero card and its exact ready state.
 * Never prompts to install when a catalog coding alias is already installed in Ollama,
 * even if VS Code globalState has no saved activeModel yet.
 */
export function resolveHeroSelection(params: {
  recommendedId: string | null;
  catalog: ReadonlyArray<Pick<ModelEntry, "id" | "ollamaTag" | "contextAlias">>;
  installedTags: Iterable<string>;
  activeModel?: string | null;
}): HeroSelectionResult {
  const norm = buildNormalizedTagSet(params.installedTags);
  const activeClean = params.activeModel ? normalizeOllamaTag(params.activeModel) : "";

  const isContextReady = (m: Pick<ModelEntry, "contextAlias">): boolean =>
    hasOllamaTag(norm, m.contextAlias);
  const isBaseInstalled = (m: Pick<ModelEntry, "ollamaTag">): boolean =>
    hasOllamaTag(norm, m.ollamaTag);

  // 1. Active model in globalState is installed & context-ready
  if (activeClean) {
    const activeMatch = params.catalog.find(
      (m) =>
        (normalizeOllamaTag(m.contextAlias) === activeClean ||
          normalizeOllamaTag(m.ollamaTag) === activeClean) &&
        isContextReady(m)
    );
    if (activeMatch) {
      return {
        heroModelId: activeMatch.id,
        status: "ready",
        autoDetectedActiveModel: null,
      };
    }
  }

  // 2. Recommended model is already context-ready in Ollama
  const rec = params.recommendedId
    ? params.catalog.find((m) => m.id === params.recommendedId) ?? null
    : null;
  if (rec && isContextReady(rec)) {
    return {
      heroModelId: rec.id,
      status: "ready",
      autoDetectedActiveModel: activeClean ? null : rec.contextAlias,
    };
  }

  // 3. Any other catalog model is already context-ready in Ollama
  const anyReady = params.catalog.find((m) => isContextReady(m));
  if (anyReady) {
    return {
      heroModelId: anyReady.id,
      status: "ready",
      autoDetectedActiveModel: activeClean ? null : anyReady.contextAlias,
    };
  }

  // 4. Recommended model base weights exist, only the 32K alias is missing
  if (rec && isBaseInstalled(rec)) {
    return {
      heroModelId: rec.id,
      status: "needs-context",
      autoDetectedActiveModel: null,
    };
  }

  // 5. Recommended model not yet downloaded
  if (rec) {
    return {
      heroModelId: rec.id,
      status: "not-installed",
      autoDetectedActiveModel: null,
    };
  }

  return {
    heroModelId: null,
    status: "no-fit",
    autoDetectedActiveModel: null,
  };
}
