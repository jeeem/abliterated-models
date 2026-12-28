import { formatGb } from "./machine";

export interface TagSizeEntry {
  name: string;
  size: number;
  digest?: string;
}

export interface ManagedStorageSummary {
  modelCount: number;
  totalBytes: number;
  dedupedBytes: number;
  summary: string;
}

export function computeManagedStorage(
  installedByUs: ReadonlySet<string>,
  currentTags: TagSizeEntry[]
): ManagedStorageSummary {
  const ownedNormalized = new Set<string>();
  for (const name of installedByUs) {
    ownedNormalized.add(name);
    ownedNormalized.add(name.replace(/:latest$/, ""));
  }

  let modelCount = 0;
  let totalBytes = 0;
  let dedupedBytes = 0;
  const seenDigests = new Set<string>();

  for (const tag of currentTags) {
    const clean = tag.name.replace(/:latest$/, "");
    if (!ownedNormalized.has(tag.name) && !ownedNormalized.has(clean)) continue;
    modelCount++;
    const sz = Number.isFinite(tag.size) && tag.size > 0 ? tag.size : 0;
    totalBytes += sz;
    if (tag.digest) {
      if (!seenDigests.has(tag.digest)) {
        seenDigests.add(tag.digest);
        dedupedBytes += sz;
      }
    } else {
      dedupedBytes += sz;
    }
  }

  const summary =
    modelCount === 0
      ? "Extension-managed models: 0 GB (0 tags)"
      : `Extension-managed models: ${formatGb(dedupedBytes)} on disk (${modelCount} tag${modelCount === 1 ? "" : "s"})`;

  return { modelCount, totalBytes, dedupedBytes, summary };
}
