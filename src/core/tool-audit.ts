export type LatencyGrade = "fast" | "ok" | "slow" | "sluggish";

export interface ToolAuditInput {
  ok: boolean;
  hasToolsCapability: boolean;
  madeValidToolCall: boolean;
  toolCallName: string | null;
  toolCallArgs: Record<string, unknown> | null;
  thinkEnabled: boolean;
  durationMs: number;
  rawAssistantContent?: string;
}

export interface ToolAuditReport {
  grade: LatencyGrade;
  passed: boolean;
  likelyTextFallback: boolean;
  argsValid: boolean;
  summary: string;
  advice: string | null;
}

export function gradeToolCallResult(input: ToolAuditInput): ToolAuditReport {
  const durationMs = Math.max(0, Number.isFinite(input.durationMs) ? input.durationMs : 0);
  const seconds = durationMs / 1000;

  let grade: LatencyGrade = "fast";
  if (seconds >= 20) grade = "sluggish";
  else if (seconds >= 8) grade = "slow";
  else if (seconds >= 2) grade = "ok";

  const argsValid =
    input.toolCallArgs !== null &&
    typeof input.toolCallArgs.path === "string" &&
    input.toolCallArgs.path.trim().length > 0;

  const rawText = (input.rawAssistantContent ?? "").trim();
  const likelyTextFallback =
    !input.madeValidToolCall &&
    rawText.length > 0 &&
    (rawText.includes("read_file") || (rawText.includes("{") && rawText.includes("path")));

  if (!input.hasToolsCapability) {
    return {
      grade,
      passed: false,
      likelyTextFallback: false,
      argsValid: false,
      summary: "Model does not advertise Ollama tool calling.",
      advice: "Switch to a catalog model that supports structured tool calls.",
    };
  }

  if (!input.ok || !input.madeValidToolCall || !argsValid) {
    const advice = likelyTextFallback
      ? "Model printed tool JSON as plain text instead of a structured tool call. Check the chat template or enable Fast coding mode."
      : input.thinkEnabled
        ? "Try turning on Fast coding mode (thinking off) and re-running the check."
        : "Try lowering context size to 16K or recreating the context copy.";
    return {
      grade,
      passed: false,
      likelyTextFallback,
      argsValid,
      summary: likelyTextFallback
        ? "Tool call fell back to plain text."
        : "Tool call check did not return a valid structured call.",
      advice,
    };
  }

  let advice: string | null = null;
  if (grade === "sluggish" || grade === "slow") {
    advice = input.thinkEnabled
      ? `Tool check took ${seconds.toFixed(1)}s with thinking on. Turn on Fast coding mode for snappier edits.`
      : `Tool check took ${seconds.toFixed(1)}s. Consider a smaller model or 16K context if edits feel slow.`;
  }

  return {
    grade,
    passed: true,
    likelyTextFallback: false,
    argsValid: true,
    summary: `Tool check passed (${grade}, ${seconds.toFixed(1)}s).`,
    advice,
  };
}
