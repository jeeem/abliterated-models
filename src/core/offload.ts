export interface OffloadSplit {
  gpuPercent: number;
  cpuPercent: number;
  mode: "full-gpu" | "hybrid" | "cpu-only";
  label: string;
}

export function computeOffloadSplit(sizeBytes: number, sizeVramBytes: number): OffloadSplit {
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || !Number.isFinite(sizeVramBytes) || sizeVramBytes <= 0) {
    return { gpuPercent: 0, cpuPercent: 100, mode: "cpu-only", label: "CPU only (0% VRAM)" };
  }

  const ratio = Math.max(0, Math.min(1, sizeVramBytes / sizeBytes));
  const gpuPercent = Math.round(ratio * 100);
  const cpuPercent = 100 - gpuPercent;

  if (gpuPercent >= 98) {
    return { gpuPercent: 100, cpuPercent: 0, mode: "full-gpu", label: "Full GPU (100% VRAM)" };
  }
  if (gpuPercent === 0) {
    return { gpuPercent: 0, cpuPercent: 100, mode: "cpu-only", label: "CPU only (0% VRAM)" };
  }
  return {
    gpuPercent,
    cpuPercent,
    mode: "hybrid",
    label: `Hybrid (${gpuPercent}% GPU / ${cpuPercent}% RAM)`,
  };
}
