export interface ProgressSnapshot {
  status: string;
  percent: number | null;
  speedMBps: number | null;
  etaSeconds: number | null;
  label: string;
}

const MB = 1_000_000;

export class PullProgressTracker {
  private firstBytes: number | null = null;
  private firstTimeMs: number | null = null;

  update(
    status: string,
    completed?: number,
    total?: number,
    nowMs: number = Date.now()
  ): ProgressSnapshot {
    if (typeof completed !== "number" || typeof total !== "number" || total <= 0) {
      return {
        status,
        percent: null,
        speedMBps: null,
        etaSeconds: null,
        label: status,
      };
    }

    const percent = Math.min(100, Math.max(0, Math.round((completed / total) * 100)));

    if (this.firstBytes === null || this.firstTimeMs === null || completed < this.firstBytes) {
      this.firstBytes = completed;
      this.firstTimeMs = nowMs;
      return {
        status,
        percent,
        speedMBps: null,
        etaSeconds: null,
        label: `${status} (${percent}%)`,
      };
    }

    const elapsedSec = (nowMs - this.firstTimeMs) / 1000;
    const deltaBytes = completed - this.firstBytes;

    if (elapsedSec < 0.25 || deltaBytes <= 0) {
      return {
        status,
        percent,
        speedMBps: null,
        etaSeconds: null,
        label: `${status} (${percent}%)`,
      };
    }

    const bytesPerSec = deltaBytes / elapsedSec;
    const speedMBps = Number((bytesPerSec / MB).toFixed(1));
    const remainingBytes = Math.max(0, total - completed);
    const etaSeconds = Math.ceil(remainingBytes / bytesPerSec);

    const etaText =
      etaSeconds >= 60
        ? `${Math.floor(etaSeconds / 60)}m ${etaSeconds % 60}s left`
        : `${etaSeconds}s left`;

    return {
      status,
      percent,
      speedMBps,
      etaSeconds,
      label: `${status} (${percent}%, ${speedMBps.toFixed(1)} MB/s, ${etaText})`,
    };
  }
}
