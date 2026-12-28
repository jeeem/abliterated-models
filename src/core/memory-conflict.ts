import { formatGb, NormalizedMachine } from "./machine";

export interface LoadedModelMemory {
  name: string;
  size: number;
}

export interface MemoryConflictResult {
  hasConflict: boolean;
  currentlyLoadedBytes: number;
  projectedBytes: number;
  message: string | null;
}

export function checkLoadedMemoryConflict(
  machine: NormalizedMachine,
  runningModels: LoadedModelMemory[],
  targetModelName: string,
  targetRequiredBytes: number
): MemoryConflictResult {
  const others = runningModels.filter(
    (m) => m.name !== targetModelName && m.name.replace(/:latest$/, "") !== targetModelName
  );
  const currentlyLoadedBytes = others.reduce(
    (sum, m) => sum + (Number.isFinite(m.size) && m.size > 0 ? m.size : 0),
    0
  );
  const projectedBytes = currentlyLoadedBytes + targetRequiredBytes;

  if (others.length > 0 && projectedBytes > machine.usableMemoryBytes) {
    const names = others.map((o) => o.name).join(", ");
    return {
      hasConflict: true,
      currentlyLoadedBytes,
      projectedBytes,
      message: `Another model is loaded (${names}, ${formatGb(currentlyLoadedBytes)}). Loading this model would need ${formatGb(projectedBytes)} of ${formatGb(machine.usableMemoryBytes)} usable memory. Unload idle models first.`,
    };
  }

  return {
    hasConflict: false,
    currentlyLoadedBytes,
    projectedBytes,
    message: null,
  };
}
