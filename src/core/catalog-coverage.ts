import { normalizeMachine } from "./machine";
import { pickModels } from "./pick";
import { ComputerProfile, ModelEntry } from "./schema";

export interface ProfileCoverageRow {
  computerId: string;
  label: string;
  hasWorking32k: boolean;
  hasWorking16k: boolean;
  hasWorking8k: boolean;
  workingCountAt32k: number;
  recommendedModelId: string | null;
}

export interface CatalogCoverageReport {
  totalProfiles: number;
  totalModels: number;
  coveredAt32k: number;
  coveredAt16k: number;
  coveredAt8k: number;
  coveragePercent32k: number;
  gapProfileIds: string[];
  unusedModelIds: string[];
  rows: ProfileCoverageRow[];
}

export function analyzeCatalogCoverage(
  computers: readonly ComputerProfile[],
  models: readonly ModelEntry[]
): CatalogCoverageReport {
  const modelList = [...models];
  const winners = new Set<string>();
  const rows: ProfileCoverageRow[] = [];

  for (const c of computers) {
    const machine = normalizeMachine(c);
    const p32 = pickModels(machine, modelList, 32768);
    const p16 = pickModels(machine, modelList, 16384);
    const p8 = pickModels(machine, modelList, 8192);

    const working32 = p32.ranked.filter((r) => r.rating === "works-for-coding").length;
    const working16 = p16.ranked.filter((r) => r.rating === "works-for-coding").length;
    const working8 = p8.ranked.filter((r) => r.rating === "works-for-coding").length;
    const recId = p32.recommended ? p32.recommended.model.id : null;
    if (recId) winners.add(recId);

    rows.push({
      computerId: c.id,
      label: c.label,
      hasWorking32k: working32 > 0,
      hasWorking16k: working16 > 0,
      hasWorking8k: working8 > 0,
      workingCountAt32k: working32,
      recommendedModelId: recId,
    });
  }

  const totalProfiles = rows.length;
  const coveredAt32k = rows.filter((r) => r.hasWorking32k).length;
  const coveredAt16k = rows.filter((r) => r.hasWorking16k).length;
  const coveredAt8k = rows.filter((r) => r.hasWorking8k).length;
  const coveragePercent32k =
    totalProfiles > 0 ? Math.round((coveredAt32k / totalProfiles) * 100) : 0;
  const gapProfileIds = rows.filter((r) => !r.hasWorking8k).map((r) => r.computerId);
  const unusedModelIds = modelList.filter((m) => !winners.has(m.id)).map((m) => m.id);

  return {
    totalProfiles,
    totalModels: modelList.length,
    coveredAt32k,
    coveredAt16k,
    coveredAt8k,
    coveragePercent32k,
    gapProfileIds,
    unusedModelIds,
    rows,
  };
}
