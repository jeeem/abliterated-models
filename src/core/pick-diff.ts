export interface PickSnapshotEntry {
  computerId: string;
  bestModelId: string | null;
  workingCount: number;
}

export interface PickDiffChange {
  computerId: string;
  beforeModelId: string | null;
  afterModelId: string | null;
  beforeWorkingCount: number;
  afterWorkingCount: number;
}

export interface PickDiffReport {
  totalProfiles: number;
  changedCount: number;
  changes: PickDiffChange[];
}

export function diffPickSnapshots(
  before: readonly PickSnapshotEntry[],
  after: readonly PickSnapshotEntry[]
): PickDiffReport {
  const beforeMap = new Map(before.map((e) => [e.computerId, e]));
  const afterMap = new Map(after.map((e) => [e.computerId, e]));
  const ids = Array.from(new Set([...beforeMap.keys(), ...afterMap.keys()])).sort();

  const changes: PickDiffChange[] = [];
  for (const id of ids) {
    const b = beforeMap.get(id);
    const a = afterMap.get(id);
    const beforeModelId = b ? b.bestModelId : null;
    const afterModelId = a ? a.bestModelId : null;
    const beforeWorkingCount = b ? b.workingCount : 0;
    const afterWorkingCount = a ? a.workingCount : 0;
    if (beforeModelId !== afterModelId || beforeWorkingCount !== afterWorkingCount) {
      changes.push({
        computerId: id,
        beforeModelId,
        afterModelId,
        beforeWorkingCount,
        afterWorkingCount,
      });
    }
  }

  return {
    totalProfiles: ids.length,
    changedCount: changes.length,
    changes,
  };
}
