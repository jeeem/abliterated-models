import { analyzeAndPatchTemplate } from "./template-fix";

export interface TemplateLintIssue {
  severity: "error" | "warning";
  code: string;
  message: string;
}

export interface TemplateLintReport {
  ok: boolean;
  issues: TemplateLintIssue[];
  hasToolsSupport: boolean;
  hasToolCallsRender: boolean;
}

function countMatches(text: string, re: RegExp): number {
  return (text.match(re) ?? []).length;
}

/**
 * Lints an Ollama Jinja/Go chat template for common coding and tool-calling failures.
 */
export function lintChatTemplate(template: string, expectsTools = true): TemplateLintReport {
  const issues: TemplateLintIssue[] = [];
  const src = template ?? "";

  if (!src.trim()) {
    return {
      ok: false,
      issues: [{ severity: "error", code: "EMPTY_TEMPLATE", message: "Chat template is empty." }],
      hasToolsSupport: false,
      hasToolCallsRender: false,
    };
  }

  if (analyzeAndPatchTemplate(src).hasLateSystemBug) {
    issues.push({
      severity: "error",
      code: "LATE_SYSTEM_BUG",
      message: "Template raises an error on late system messages. Patch it before using VS Code Chat.",
    });
  }

  const jinjaIfs = countMatches(src, /\{%-?\s*if\b/g);
  const jinjaEndifs = countMatches(src, /\{%-?\s*endif\b/g);
  if (jinjaIfs !== jinjaEndifs) {
    issues.push({
      severity: "error",
      code: "UNBALANCED_IF",
      message: `Unbalanced Jinja if/endif tags (${jinjaIfs} if vs ${jinjaEndifs} endif).`,
    });
  }

  const jinjaFors = countMatches(src, /\{%-?\s*for\b/g);
  const jinjaEndfors = countMatches(src, /\{%-?\s*endfor\b/g);
  if (jinjaFors !== jinjaEndfors) {
    issues.push({
      severity: "error",
      code: "UNBALANCED_FOR",
      message: `Unbalanced Jinja for/endfor tags (${jinjaFors} for vs ${jinjaEndfors} endfor).`,
    });
  }

  const hasToolsSupport = /\.Tools\b|\btools\b/.test(src);
  const hasToolCallsRender = /\.ToolCalls\b|\btool_calls\b/.test(src);

  if (expectsTools && !hasToolsSupport) {
    issues.push({
      severity: "warning",
      code: "MISSING_TOOLS_BLOCK",
      message: "Template does not reference .Tools or tools; tool definitions may be ignored.",
    });
  }
  if (expectsTools && !hasToolCallsRender) {
    issues.push({
      severity: "warning",
      code: "MISSING_TOOL_CALLS",
      message: "Template does not render .ToolCalls or tool_calls in assistant history.",
    });
  }

  const ok = issues.every((i) => i.severity !== "error");
  return { ok, issues, hasToolsSupport, hasToolCallsRender };
}
