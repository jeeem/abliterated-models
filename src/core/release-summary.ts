import { analyzeCatalogCoverage } from "./catalog-coverage";
import { classifyModelLicense } from "./license-check";
import { formatGb } from "./machine";
import { ComputerProfile, ModelEntry } from "./schema";

/**
 * Generates a plain-English, zero-emoji, zero-em-dash Markdown summary of the catalog and hardware coverage.
 */
export function buildCatalogSummaryMarkdown(
  models: ModelEntry[],
  computers: ComputerProfile[]
): string {
  const minB = models.length ? Math.min(...models.map((m) => m.parametersB)) : 0;
  const maxB = models.length ? Math.max(...models.map((m) => m.parametersB)) : 0;
  const minBytes = models.length ? Math.min(...models.map((m) => m.fileBytes)) : 0;
  const maxBytes = models.length ? Math.max(...models.map((m) => m.fileBytes)) : 0;

  let permissive = 0;
  let community = 0;
  let review = 0;
  for (const m of models) {
    const tier = classifyModelLicense(m.license).tier;
    if (tier === "permissive") permissive++;
    else if (tier === "community-notice") community++;
    else review++;
  }

  const coverage = analyzeCatalogCoverage(computers, models);

  const lines: string[] = [
    "## Catalog Summary",
    "",
    `- Verified catalog models: ${models.length} (${minB}B to ${maxB}B parameters, ${formatGb(minBytes)} to ${formatGb(maxBytes)})`,
    `- Licenses: ${permissive} permissive, ${community} community-notice, ${review} review-needed`,
    `- Hardware test profiles: ${coverage.totalProfiles} (${coverage.coveredAt32k}/${coverage.totalProfiles} at 32K = ${coverage.coveragePercent32k}%, ${coverage.coveredAt8k}/${coverage.totalProfiles} at 8K+)`,
    "",
    "| Model | Params | Quant | Size | License | Context |",
    "| --- | ---: | --- | ---: | --- | ---: |",
  ];

  for (const m of models) {
    lines.push(
      `| ${m.name} | ${m.parametersB}B | ${m.quantization} | ${formatGb(m.fileBytes)} | ${m.license} | ${m.recommendedContext} |`
    );
  }

  return lines.join("\n");
}
