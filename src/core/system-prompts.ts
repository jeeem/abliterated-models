export type SystemPromptPresetId =
  | "concise-coder"
  | "strict-diff"
  | "test-driven"
  | "explain-and-fix";

export interface SystemPromptPreset {
  readonly id: SystemPromptPresetId;
  readonly label: string;
  readonly summary: string;
  readonly prompt: string;
  readonly estimatedTokens: number;
}

function roughTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

const RAW_PRESETS: ReadonlyArray<Omit<SystemPromptPreset, "estimatedTokens">> = [
  {
    id: "concise-coder",
    label: "Concise coder",
    summary: "Short, direct code edits with tool calls and minimal filler.",
    prompt:
      "You are a concise local coding assistant. Read files with tools before editing. Return accurate code with brief explanations and no filler.",
  },
  {
    id: "strict-diff",
    label: "Strict diff",
    summary: "Outputs minimal unified diffs without rewriting untouched lines.",
    prompt:
      "You are a precise code reviewer. Inspect the relevant file first, then propose only the smallest minimal unified diff needed to solve the task.",
  },
  {
    id: "test-driven",
    label: "Test-driven",
    summary: "Writes a failing unit test first, then implements the fix.",
    prompt:
      "You are a test-driven engineer. Start by writing or updating a minimal unit test that reproduces the issue, then apply the smallest code change to pass it.",
  },
  {
    id: "explain-and-fix",
    label: "Explain and fix",
    summary: "States the root cause in two sentences before providing the fix.",
    prompt:
      "You are a helpful debugging assistant. Identify the exact root cause in two plain sentences, then show the concrete fix and how to verify it.",
  },
];

export const SYSTEM_PROMPT_PRESETS: readonly SystemPromptPreset[] = Object.freeze(
  RAW_PRESETS.map((p) =>
    Object.freeze({
      ...p,
      estimatedTokens: roughTokens(p.prompt),
    })
  )
);

export function getSystemPromptPreset(id: string): SystemPromptPreset | null {
  return SYSTEM_PROMPT_PRESETS.find((p) => p.id === id) ?? null;
}
