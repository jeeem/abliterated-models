import { NormalizedMachine, formatGb } from "./machine";

export interface HardwareDiffResult {
  changed: boolean;
  reasons: string[];
  ramDeltaBytes: number;
  diskDeltaBytes: number;
  gpuChanged: boolean;
  osChanged: boolean;
}

const DISK_NOISE_THRESHOLD_BYTES = 5_000_000_000;

/**
 * Compares two normalized machine snapshots and reports only meaningful hardware changes
 * (ignoring <5 GB OS disk cache fluctuations).
 */
export function diffHardwareProfiles(
  before: NormalizedMachine,
  after: NormalizedMachine
): HardwareDiffResult {
  const reasons: string[] = [];
  const ramDeltaBytes = after.totalRamBytes - before.totalRamBytes;
  const diskDeltaBytes = after.freeDiskBytes - before.freeDiskBytes;
  const gpuChanged =
    before.gpu.vendor !== after.gpu.vendor ||
    before.gpu.name !== after.gpu.name ||
    before.gpu.vramBytes !== after.gpu.vramBytes ||
    before.gpu.unifiedMemory !== after.gpu.unifiedMemory;
  const osChanged = before.os !== after.os || before.arch !== after.arch;

  if (osChanged) {
    reasons.push(`Platform changed from ${before.os}/${before.arch} to ${after.os}/${after.arch}.`);
  }
  if (Math.abs(ramDeltaBytes) >= 500_000_000) {
    const dir = ramDeltaBytes > 0 ? "increased" : "decreased";
    reasons.push(`Total RAM ${dir} by ${formatGb(Math.abs(ramDeltaBytes))}.`);
  }
  if (gpuChanged) {
    reasons.push(`GPU changed from ${before.gpu.name} to ${after.gpu.name}.`);
  }
  if (Math.abs(diskDeltaBytes) >= DISK_NOISE_THRESHOLD_BYTES) {
    const dir = diskDeltaBytes > 0 ? "increased" : "dropped";
    reasons.push(`Free disk ${dir} by ${formatGb(Math.abs(diskDeltaBytes))}.`);
  }

  return {
    changed: reasons.length > 0,
    reasons,
    ramDeltaBytes,
    diskDeltaBytes,
    gpuChanged,
    osChanged,
  };
}
