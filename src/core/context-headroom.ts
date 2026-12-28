export type HeadroomStatus = "healthy" | "tight" | "overflow";

export interface ContextHeadroomResult {
  contextTokens: number;
  usedTokens: number;
  reservedOutputTokens: number;
  remainingPromptTokens: number;
  utilizationPercent: number;
  status: HeadroomStatus;
  tip: string | null;
}

export function computeContextHeadroom(
  contextTokens: number,
  systemTokens: number,
  workspaceFilesTokens: number,
  historyTokens: number,
  reservedOutputTokens = 1024
): ContextHeadroomResult {
  const ctx = Math.max(1024, Math.floor(Number.isFinite(contextTokens) ? contextTokens : 8192));
  const sys = Math.max(0, Math.floor(Number.isFinite(systemTokens) ? systemTokens : 0));
  const files = Math.max(0, Math.floor(Number.isFinite(workspaceFilesTokens) ? workspaceFilesTokens : 0));
  const hist = Math.max(0, Math.floor(Number.isFinite(historyTokens) ? historyTokens : 0));
  const outBuf = Math.max(0, Math.min(Math.floor(ctx * 0.5), Math.floor(reservedOutputTokens)));

  const usedTokens = sys + files + hist;
  const availableForPrompt = Math.max(1, ctx - outBuf);
  const remainingPromptTokens = Math.max(0, availableForPrompt - usedTokens);
  const utilizationPercent = Math.min(100, Math.round((usedTokens / availableForPrompt) * 100));

  let status: HeadroomStatus = "healthy";
  let tip: string | null = null;
  if (usedTokens >= availableForPrompt || utilizationPercent >= 95) {
    status = "overflow";
    tip = "Context window is nearly full. Start a fresh chat or switch to a 32K context alias.";
  } else if (utilizationPercent >= 75) {
    status = "tight";
    tip = "Over 75% of prompt headroom is used. Close unrelated files or trim chat history soon.";
  }

  return {
    contextTokens: ctx,
    usedTokens,
    reservedOutputTokens: outBuf,
    remainingPromptTokens,
    utilizationPercent,
    status,
    tip,
  };
}
