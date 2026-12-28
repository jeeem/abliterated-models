import { GpuInfo, RawSystemInfo } from "./schema";

export type UsableMemorySource = "unified-memory" | "dedicated-vram" | "system-ram";

export interface NormalizedMachine {
  os: "macos" | "windows" | "linux";
  arch: string;
  totalRamBytes: number;
  freeDiskBytes: number;
  gpu: GpuInfo;
  usableMemoryBytes: number;
  usableMemorySource: UsableMemorySource;
  memorySummary: string;
  isSimulated?: boolean;
}

export interface HardwareOverride {
  usableMemoryGb?: number | null;
  freeDiskGb?: number | null;
}

const GB = 1_000_000_000;

export function formatGb(bytes: number): string {
  return `${(bytes / GB).toFixed(1)} GB`;
}

/**
 * Turns raw system info into normalized usable memory for local models.
 * Monotonicity guarantee: for machines of the same OS and GPU type,
 * increasing totalRamBytes, vramBytes, or freeDiskBytes never lowers usableMemoryBytes.
 */
export function normalizeMachine(raw: RawSystemInfo): NormalizedMachine {
  const totalRamBytes = Math.max(0, Math.floor(raw.totalRamBytes));
  const freeDiskBytes = Math.max(0, Math.floor(raw.freeDiskBytes));

  let usableMemoryBytes: number;
  let usableMemorySource: UsableMemorySource;

  if (typeof raw.explicitUsableMemoryBytes === "number" && raw.explicitUsableMemoryBytes > 0) {
    usableMemoryBytes = Math.min(Math.floor(raw.explicitUsableMemoryBytes), totalRamBytes);
    usableMemorySource = raw.gpu.unifiedMemory
      ? "unified-memory"
      : raw.gpu.vramBytes && raw.gpu.vramBytes > 0
        ? "dedicated-vram"
        : "system-ram";
  } else if (raw.gpu.unifiedMemory) {
    usableMemoryBytes = Math.floor(totalRamBytes * 0.66875);
    usableMemorySource = "unified-memory";
  } else if (raw.gpu.vramBytes !== null && raw.gpu.vramBytes > 0) {
    const vramUsable = Math.floor(raw.gpu.vramBytes * 0.9);
    const ramUsable = Math.floor(totalRamBytes * 0.7);
    if (vramUsable >= ramUsable) {
      usableMemoryBytes = vramUsable;
      usableMemorySource = "dedicated-vram";
    } else {
      usableMemoryBytes = ramUsable;
      usableMemorySource = "system-ram";
    }
  } else {
    usableMemoryBytes = Math.floor(totalRamBytes * 0.75);
    usableMemorySource = "system-ram";
  }

  const sourceLabel =
    usableMemorySource === "unified-memory"
      ? "unified memory"
      : usableMemorySource === "dedicated-vram"
        ? "GPU VRAM"
        : "system RAM";

  const gpuLabel =
    raw.gpu.vendor === "none"
      ? "No dedicated GPU (CPU mode)"
      : raw.gpu.vramBytes && !raw.gpu.unifiedMemory
        ? `${raw.gpu.name} (${formatGb(raw.gpu.vramBytes)} VRAM)`
        : raw.gpu.name;

  const memorySummary = `${formatGb(usableMemoryBytes)} usable (${sourceLabel}) | ${formatGb(totalRamBytes)} RAM | ${formatGb(freeDiskBytes)} free disk | ${gpuLabel}`;

  return {
    os: raw.os,
    arch: raw.arch,
    totalRamBytes,
    freeDiskBytes,
    gpu: raw.gpu,
    usableMemoryBytes,
    usableMemorySource,
    memorySummary,
    isSimulated: false,
  };
}

/**
 * Applies optional "What if" hardware overrides for testing or VM environments.
 */
export function applyHardwareOverride(
  machine: NormalizedMachine,
  override: HardwareOverride
): NormalizedMachine {
  const hasMem =
    typeof override.usableMemoryGb === "number" &&
    Number.isFinite(override.usableMemoryGb) &&
    override.usableMemoryGb > 0;
  const hasDisk =
    typeof override.freeDiskGb === "number" &&
    Number.isFinite(override.freeDiskGb) &&
    override.freeDiskGb >= 0;

  if (!hasMem && !hasDisk) {
    return machine;
  }

  const usableMemoryBytes = hasMem
    ? Math.floor((override.usableMemoryGb as number) * GB)
    : machine.usableMemoryBytes;
  const freeDiskBytes = hasDisk
    ? Math.floor((override.freeDiskGb as number) * GB)
    : machine.freeDiskBytes;

  return {
    ...machine,
    usableMemoryBytes,
    freeDiskBytes,
    isSimulated: true,
    memorySummary: `Simulated: ${formatGb(usableMemoryBytes)} usable | ${formatGb(freeDiskBytes)} free disk`,
  };
}
