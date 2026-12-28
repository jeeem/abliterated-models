import { evaluateFit, DEFAULT_TARGET_CONTEXT } from "./fit";
import { formatGb, NormalizedMachine } from "./machine";
import { ModelEntry } from "./schema";

export interface PreflightResult {
  allowed: boolean;
  severity: "ok" | "warn" | "block";
  title: string;
  reason: string;
  suggestedAlternativeId: string | null;
}

/**
 * Checks free disk and usable memory BEFORE starting a multi-GB Ollama download.
 */
export function runPreflightCheck(
  machine: NormalizedMachine,
  model: ModelEntry,
  allModels: ModelEntry[],
  targetContext: number = DEFAULT_TARGET_CONTEXT
): PreflightResult {
  const ev = evaluateFit(machine, model, targetContext);

  if (machine.freeDiskBytes < ev.requiredDiskBytes) {
    const alt = allModels.find(
      (m) => m.id !== model.id && evaluateFit(machine, m, targetContext).rating === "works-for-coding"
    );
    return {
      allowed: false,
      severity: "block",
      title: "Not enough free disk space",
      reason: `Download blocked before starting: ${model.name} needs ${formatGb(ev.requiredDiskBytes)} free (${formatGb(model.fileBytes)} file plus 5.0 GB headroom), but only ${formatGb(machine.freeDiskBytes)} is free.`,
      suggestedAlternativeId: alt?.id ?? null,
    };
  }

  if (ev.rating === "too-big") {
    const alt = allModels.find(
      (m) => m.id !== model.id && evaluateFit(machine, m, targetContext).rating === "works-for-coding"
    );
    return {
      allowed: false,
      severity: "block",
      title: "Model is too large for this computer's memory",
      reason: ev.reason,
      suggestedAlternativeId: alt?.id ?? null,
    };
  }

  if (ev.rating === "chat-only") {
    return {
      allowed: true,
      severity: "warn",
      title: "Fits for chat only at this context size",
      reason: ev.reason,
      suggestedAlternativeId: null,
    };
  }

  return {
    allowed: true,
    severity: "ok",
    title: "Ready to download",
    reason: ev.reason,
    suggestedAlternativeId: null,
  };
}
