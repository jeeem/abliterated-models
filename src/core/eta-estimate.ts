export interface DownloadEstimate {
  seconds: number;
  label: string;
}

export function estimateDownloadDuration(
  fileBytes: number,
  mbps: number = 100
): DownloadEstimate {
  if (!Number.isFinite(fileBytes) || fileBytes <= 0 || !Number.isFinite(mbps) || mbps <= 0) {
    return { seconds: 0, label: "<1 min" };
  }

  const bytesPerSec = (mbps * 1_000_000) / 8;
  const seconds = Math.ceil(fileBytes / bytesPerSec);

  if (seconds < 60) {
    return { seconds, label: `~${seconds}s at ${mbps} Mbps` };
  }
  const mins = Math.round(seconds / 60);
  if (mins < 60) {
    return { seconds, label: `~${mins} min at ${mbps} Mbps` };
  }
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return { seconds, label: `~${hrs}h ${remMins}m at ${mbps} Mbps` };
}
