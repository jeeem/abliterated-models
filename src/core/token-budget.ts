export interface FileTokenBudget {
  estimatedTokens: number;
  targetContext: number;
  percentOfContext: number;
  status: "comfortable" | "tight" | "too-large";
  message: string;
}

const RESERVED_SYSTEM_TOKENS = 4096;

export function estimateFileTokenBudget(
  charCount: number,
  targetContext: number = 32768
): FileTokenBudget {
  const safeChars = Math.max(0, Math.floor(Number.isFinite(charCount) ? charCount : 0));
  const safeCtx = Math.max(4096, Math.floor(Number.isFinite(targetContext) ? targetContext : 32768));
  const estimatedTokens = Math.ceil(safeChars / 4);
  const usableForFiles = Math.max(1024, safeCtx - RESERVED_SYSTEM_TOKENS);
  const percentOfContext = Math.round((estimatedTokens / usableForFiles) * 100);

  if (estimatedTokens > usableForFiles) {
    return {
      estimatedTokens,
      targetContext: safeCtx,
      percentOfContext,
      status: "too-large",
      message: `Active file (~${estimatedTokens} tokens) exceeds available ${Math.round(safeCtx / 1024)}K coding budget.`,
    };
  }
  if (percentOfContext > 50) {
    return {
      estimatedTokens,
      targetContext: safeCtx,
      percentOfContext,
      status: "tight",
      message: `Active file (~${estimatedTokens} tokens) uses ${percentOfContext}% of your ${Math.round(safeCtx / 1024)}K coding budget.`,
    };
  }
  return {
    estimatedTokens,
    targetContext: safeCtx,
    percentOfContext,
    status: "comfortable",
    message: `Active file (~${estimatedTokens} tokens, ${percentOfContext}% of ${Math.round(safeCtx / 1024)}K budget).`,
  };
}
