export interface TemplateAnalysis {
  hasLateSystemBug: boolean;
  patched: boolean;
  patchedTemplate: string;
  summary: string;
}

const LATE_SYSTEM_GUARD_RE =
  /(\{%-?\s*if\s+not\s+loop\.first\s*-?%\})\s*\{\{-?\s*raise_exception\(\s*['"]System message must be at the beginning\.?['"]\s*\)\s*-?\}\}\s*(\{%-?\s*endif\s*-?%\})/g;

const STANDALONE_RAISE_RE =
  /\{\{-?\s*raise_exception\(\s*['"]System message must be at the beginning\.?['"]\s*\)\s*-?\}\}/g;

const SAFE_LATE_SYSTEM_EXPR =
  "{{- '<|im_start|>system\\n' + content + '<|im_end|>\\n' }}";

export function analyzeAndPatchTemplate(template: string): TemplateAnalysis {
  if (!template || typeof template !== "string") {
    return {
      hasLateSystemBug: false,
      patched: false,
      patchedTemplate: template ?? "",
      summary: "No chat template found.",
    };
  }

  if (LATE_SYSTEM_GUARD_RE.test(template)) {
    LATE_SYSTEM_GUARD_RE.lastIndex = 0;
    const patchedTemplate = template.replace(
      LATE_SYSTEM_GUARD_RE,
      `$1\n            ${SAFE_LATE_SYSTEM_EXPR}\n        $2`
    );
    return {
      hasLateSystemBug: true,
      patched: true,
      patchedTemplate,
      summary: "Detected and patched late system message guard so mid-chat system messages render cleanly.",
    };
  }

  if (STANDALONE_RAISE_RE.test(template)) {
    STANDALONE_RAISE_RE.lastIndex = 0;
    const patchedTemplate = template.replace(STANDALONE_RAISE_RE, SAFE_LATE_SYSTEM_EXPR);
    return {
      hasLateSystemBug: true,
      patched: true,
      patchedTemplate,
      summary: "Detected and patched late system message exception.",
    };
  }

  return {
    hasLateSystemBug: false,
    patched: false,
    patchedTemplate: template,
    summary: "Template does not reject late system messages.",
  };
}
