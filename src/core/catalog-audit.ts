import { ModelEntry } from "./schema";

export interface CatalogAuditResult {
  ok: boolean;
  issues: string[];
}

export function auditCatalogIntegrity(models: ModelEntry[]): CatalogAuditResult {
  const issues: string[] = [];
  const seenIds = new Set<string>();
  const seenShas = new Set<string>();
  const seenAliases = new Set<string>();
  const seenTags = new Set<string>();

  for (const m of models) {
    if (seenIds.has(m.id)) issues.push(`Duplicate model id: ${m.id}`);
    seenIds.add(m.id);

    if (seenShas.has(m.sha256)) issues.push(`Duplicate sha256 in ${m.id}: ${m.sha256}`);
    seenShas.add(m.sha256);

    if (seenAliases.has(m.contextAlias)) issues.push(`Duplicate contextAlias in ${m.id}: ${m.contextAlias}`);
    seenAliases.add(m.contextAlias);

    if (seenTags.has(m.ollamaTag)) issues.push(`Duplicate ollamaTag in ${m.id}: ${m.ollamaTag}`);
    seenTags.add(m.ollamaTag);

    if (m.fileBytes < 100_000_000 || m.fileBytes > 500_000_000_000) {
      issues.push(`Suspicious fileBytes in ${m.id}: ${m.fileBytes}`);
    }
  }

  return { ok: issues.length === 0, issues };
}
