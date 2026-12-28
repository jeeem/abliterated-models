export type ThinkingLevel = boolean | "low" | "medium" | "high";

/**
 * Generates a VS Code User Settings JSON snippet for Ollama's official extension
 * (ollama.thinkingLevels) so users can toggle thinking off for fast local coding.
 */
export function buildThinkingLevelsSnippet(
  modelName: string,
  level: ThinkingLevel = false
): string {
  const cleanName = modelName.trim();
  if (!cleanName) {
    throw new Error("Model name cannot be empty.");
  }
  return JSON.stringify(
    {
      "ollama.thinkingLevels": {
        [cleanName]: level,
      },
    },
    null,
    2
  );
}
