export type PullFailureCategory =
  | "disk-full"
  | "network-drop"
  | "manifest-missing"
  | "rate-limited"
  | "daemon-stopped"
  | "checksum-mismatch"
  | "unknown";

export interface PullFailurePlan {
  category: PullFailureCategory;
  retryable: boolean;
  maxAttempts: number;
  nextDelayMs: number | null;
  guidance: string;
}

const BACKOFF_SCHEDULE_MS = [2000, 6000, 15000] as const;

export function classifyPullFailure(errorMessage: string, attempt = 1): PullFailurePlan {
  const msg = (errorMessage || "").toLowerCase();
  const safeAttempt = Math.max(1, Math.floor(Number.isFinite(attempt) ? attempt : 1));
  const maxAttempts = BACKOFF_SCHEDULE_MS.length;
  const delay = safeAttempt <= maxAttempts ? BACKOFF_SCHEDULE_MS[safeAttempt - 1] : null;

  if (/no space left|enospc|disk full|not enough space/.test(msg)) {
    return {
      category: "disk-full",
      retryable: false,
      maxAttempts: 0,
      nextDelayMs: null,
      guidance: "Your disk ran out of free space. Free up space or remove an unused model before retrying.",
    };
  }

  if (/404|manifest unknown|file does not exist|not found|401|403|unauthorized/.test(msg)) {
    return {
      category: "manifest-missing",
      retryable: false,
      maxAttempts: 0,
      nextDelayMs: null,
      guidance: "The remote model tag was not found or requires access. Check the catalog or update the extension.",
    };
  }

  if (/econnrefused|unreachable|connect.*11434|server not running/.test(msg)) {
    return {
      category: "daemon-stopped",
      retryable: false,
      maxAttempts: 0,
      nextDelayMs: null,
      guidance: "Ollama stopped or is not running. Start Ollama and retry the download.",
    };
  }

  if (/429|too many requests|rate limit|503|service unavailable/.test(msg)) {
    return {
      category: "rate-limited",
      retryable: delay !== null,
      maxAttempts,
      nextDelayMs: delay,
      guidance: "The registry is temporarily rate-limiting requests. Wait a moment and retry; Ollama resumes completed layers.",
    };
  }

  if (/sha256|digest mismatch|checksum|corrupt/.test(msg)) {
    return {
      category: "checksum-mismatch",
      retryable: delay !== null,
      maxAttempts,
      nextDelayMs: delay,
      guidance: "A downloaded layer failed digest verification. Retrying will re-fetch the damaged blob.",
    };
  }

  if (/econnreset|etimedout|eof|socket hang up|network|fetch failed|stream/.test(msg)) {
    return {
      category: "network-drop",
      retryable: delay !== null,
      maxAttempts,
      nextDelayMs: delay,
      guidance: "The download connection dropped. Retry to resume from already downloaded layers.",
    };
  }

  return {
    category: "unknown",
    retryable: false,
    maxAttempts: 0,
    nextDelayMs: null,
    guidance: "Download failed unexpectedly. Check Ollama logs and try again.",
  };
}
