export interface ReadinessInput {
  ollamaRunning: boolean;
  ollamaVersionOk: boolean;
  ollamaExtensionInstalled: boolean;
  hasRecommendedModelInstalled: boolean;
  activeModelCheckedOk: boolean;
  freeDiskBytes: number;
}

export type ReadinessLabel = "Ready" | "Almost ready" | "Needs setup";

export interface ReadinessScorecard {
  score: number;
  label: ReadinessLabel;
  nextSteps: string[];
}

const MIN_HEALTHY_DISK = 5_000_000_000;

/**
 * Computes a 0-100 local coding readiness score with ordered plain-English next steps.
 */
export function computeReadinessScore(input: ReadinessInput): ReadinessScorecard {
  let score = 0;
  const nextSteps: string[] = [];

  if (input.ollamaRunning) {
    score += 30;
  } else {
    nextSteps.push("Start Ollama locally so the extension can reach http://127.0.0.1:11434.");
  }

  if (input.ollamaRunning && input.ollamaVersionOk) {
    score += 10;
  } else if (input.ollamaRunning && !input.ollamaVersionOk) {
    nextSteps.push("Update Ollama to the latest version for full Qwen3.5 and tool-call support.");
  }

  if (input.ollamaExtensionInstalled) {
    score += 15;
  } else {
    nextSteps.push("Install the Ollama.ollama VS Code extension so VS Code Chat sees local models.");
  }

  if (input.hasRecommendedModelInstalled) {
    score += 25;
  } else {
    nextSteps.push("Click 1-Click Install & Set Up to pull and configure your recommended coding model.");
  }

  if (input.activeModelCheckedOk) {
    score += 10;
  } else if (input.hasRecommendedModelInstalled) {
    nextSteps.push("Run Check Active Model to confirm tool calls and late system messages pass.");
  }

  if (input.freeDiskBytes >= MIN_HEALTHY_DISK) {
    score += 10;
  } else {
    nextSteps.push("Free at least 5.0 GB of disk space for smooth model updates and swap headroom.");
  }

  const label: ReadinessLabel =
    score >= 90 ? "Ready" : score >= 55 ? "Almost ready" : "Needs setup";

  return { score, label, nextSteps };
}
