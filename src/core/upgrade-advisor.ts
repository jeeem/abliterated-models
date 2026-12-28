import { applyHardwareOverride, formatGb, NormalizedMachine } from "./machine";
import { pickModels } from "./pick";
import { ModelEntry } from "./schema";

export type UpgradeAction = "already-optimal" | "free-disk" | "more-memory";

export interface HardwareUpgradeAdvice {
  action: UpgradeAction;
  currentBestModelId: string | null;
  unlockedModelId: string | null;
  additionalDiskGb: number;
  additionalUsableMemoryGb: number;
  summary: string;
}

const GB = 1_000_000_000;

export function adviseHardwareUpgrade(
  machine: NormalizedMachine,
  catalogModels: readonly ModelEntry[]
): HardwareUpgradeAdvice {
  const models = [...catalogModels];
  if (models.length === 0) {
    return {
      action: "already-optimal",
      currentBestModelId: null,
      unlockedModelId: null,
      additionalDiskGb: 0,
      additionalUsableMemoryGb: 0,
      summary: "No catalog models available to evaluate.",
    };
  }

  const currentPick = pickModels(machine, models, 32768);
  const currentBestId = currentPick.recommended ? currentPick.recommended.model.id : null;
  const currentBestRank = currentPick.recommended ? currentPick.recommended.model.parametersB : 0;

  // Check if freeing disk alone unlocks a better model
  const unlimitedDiskMachine = applyHardwareOverride(machine, { freeDiskGb: 200 });
  const diskPick = pickModels(unlimitedDiskMachine, models, 32768);
  if (
    diskPick.recommended &&
    (diskPick.recommended.model.id !== currentBestId ||
      diskPick.recommended.model.parametersB > currentBestRank)
  ) {
    const targetModel = diskPick.recommended.model;
    const neededDiskBytes = Math.ceil(targetModel.fileBytes * 1.25) - machine.freeDiskBytes;
    const additionalDiskGb = Math.max(1, Math.ceil(neededDiskBytes / GB));
    return {
      action: "free-disk",
      currentBestModelId: currentBestId,
      unlockedModelId: targetModel.id,
      additionalDiskGb,
      additionalUsableMemoryGb: 0,
      summary: `Free ~${additionalDiskGb} GB of disk space to unlock ${targetModel.name} without any hardware upgrade.`,
    };
  }

  // Probe realistic usable memory steps (+4, +8, +12, +16, +24 GB)
  const currentUsableGb = machine.usableMemoryBytes / GB;
  for (const deltaGb of [4, 8, 12, 16, 24]) {
    const simulated = applyHardwareOverride(machine, {
      usableMemoryGb: Math.ceil(currentUsableGb + deltaGb),
      freeDiskGb: Math.max(Math.ceil(machine.freeDiskBytes / GB), 40),
    });
    const nextPick = pickModels(simulated, models, 32768);
    if (
      nextPick.recommended &&
      nextPick.recommended.model.id !== currentBestId &&
      nextPick.recommended.model.parametersB > currentBestRank
    ) {
      return {
        action: "more-memory",
        currentBestModelId: currentBestId,
        unlockedModelId: nextPick.recommended.model.id,
        additionalDiskGb: 0,
        additionalUsableMemoryGb: deltaGb,
        summary: `Adding +${deltaGb} GB of usable memory (to ~${formatGb((currentUsableGb + deltaGb) * GB)}) unlocks ${nextPick.recommended.model.name}.`,
      };
    }
  }

  return {
    action: "already-optimal",
    currentBestModelId: currentBestId,
    unlockedModelId: currentBestId,
    additionalDiskGb: 0,
    additionalUsableMemoryGb: 0,
    summary: currentBestId
      ? `Your machine already runs the strongest coding pick in the catalog (${currentPick.recommended?.model.name}).`
      : "No catalog model unlocks within +24 GB of usable memory.",
  };
}
