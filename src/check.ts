import { analyzeAndPatchTemplate } from "./core/template-fix";
import { OllamaClient, OllamaError, OllamaToolDefinition } from "./ollama";

export interface CheckResult {
  ok: boolean;
  modelName: string;
  hasToolsCapability: boolean;
  hasLateSystemTemplateBug: boolean;
  lateSystemMessageOk: boolean | null;
  madeValidToolCall: boolean;
  toolCallName: string | null;
  toolCallArgs: Record<string, unknown> | null;
  thinkEnabled: boolean;
  durationMs: number;
  reason: string;
}

export interface CheckOptions {
  numCtx?: number;
  think?: boolean;
  testLateSystemMessage?: boolean;
  signal?: AbortSignal;
}

const CHECK_TOOL: OllamaToolDefinition = {
  type: "function",
  function: {
    name: "read_file",
    description: "Read a source file from the workspace by relative path.",
    parameters: {
      type: "object",
      properties: {
        path: {
          type: "string",
          description: "Relative path to the file, such as src/index.ts",
        },
      },
      required: ["path"],
    },
  },
};

function parseToolArgs(
  raw: Record<string, unknown> | string | undefined
): Record<string, unknown> | null {
  if (!raw) return null;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw) as unknown;
      return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  return raw;
}

export async function runPostInstallCheck(
  client: OllamaClient,
  modelName: string,
  options: CheckOptions = {}
): Promise<CheckResult> {
  const started = Date.now();
  const thinkEnabled = options.think ?? false;

  try {
    const show = await client.showModel(modelName);
    const capabilities = Array.isArray(show.capabilities) ? show.capabilities : [];
    const hasToolsCapability = capabilities.includes("tools");
    const templateAnalysis = analyzeAndPatchTemplate(show.template ?? "");

    if (!hasToolsCapability) {
      return {
        ok: false,
        modelName,
        hasToolsCapability: false,
        hasLateSystemTemplateBug: templateAnalysis.hasLateSystemBug,
        lateSystemMessageOk: null,
        madeValidToolCall: false,
        toolCallName: null,
        toolCallArgs: null,
        thinkEnabled,
        durationMs: Date.now() - started,
        reason: `Model "${modelName}" does not advertise the "tools" capability in Ollama.`,
      };
    }

    const response = await client.chat(
      {
        model: modelName,
        messages: [
          {
            role: "system",
            content:
              "You are a coding assistant in VS Code. Use the provided tool when asked to read a file.",
          },
          {
            role: "user",
            content: 'Use the read_file tool to open "src/index.ts". Do not guess the contents.',
          },
        ],
        tools: [CHECK_TOOL],
        stream: false,
        think: thinkEnabled,
        options: {
          temperature: 0,
          num_ctx: options.numCtx ?? 4096,
          num_predict: 256,
        },
      },
      options.signal
    );

    const toolCalls = response.message?.tool_calls;
    if (!Array.isArray(toolCalls) || toolCalls.length === 0) {
      return {
        ok: false,
        modelName,
        hasToolsCapability: true,
        hasLateSystemTemplateBug: templateAnalysis.hasLateSystemBug,
        lateSystemMessageOk: null,
        madeValidToolCall: false,
        toolCallName: null,
        toolCallArgs: null,
        thinkEnabled,
        durationMs: Date.now() - started,
        reason: "Model answered, but did not make a tool call.",
      };
    }

    const first = toolCalls[0];
    const name = first?.function?.name ?? null;
    const args = parseToolArgs(first?.function?.arguments);
    const pathArg = typeof args?.path === "string" ? args.path.trim() : "";

    if (name !== "read_file" || pathArg.length === 0) {
      return {
        ok: false,
        modelName,
        hasToolsCapability: true,
        hasLateSystemTemplateBug: templateAnalysis.hasLateSystemBug,
        lateSystemMessageOk: null,
        madeValidToolCall: false,
        toolCallName: name,
        toolCallArgs: args,
        thinkEnabled,
        durationMs: Date.now() - started,
        reason: `Model returned an invalid tool call (${name ?? "none"}).`,
      };
    }

    let lateSystemMessageOk: boolean | null = null;
    if (options.testLateSystemMessage) {
      try {
        await client.chat(
          {
            model: modelName,
            messages: [
              { role: "system", content: "You are a concise coding helper." },
              { role: "user", content: "Reply with OK." },
              { role: "assistant", content: "OK" },
              { role: "system", content: "Keep answers to one word." },
              { role: "user", content: "Reply with READY." },
            ],
            stream: false,
            think: false,
            options: { temperature: 0, num_ctx: options.numCtx ?? 4096, num_predict: 16 },
          },
          options.signal
        );
        lateSystemMessageOk = true;
      } catch {
        lateSystemMessageOk = false;
      }
    }

    const durationMs = Date.now() - started;
    const modeNote = thinkEnabled ? "thinking on" : "fast mode (thinking off)";
    const lateNote =
      lateSystemMessageOk === true
        ? "; late system message OK"
        : lateSystemMessageOk === false
          ? "; late system message failed (patch template)"
          : "";

    return {
      ok: true,
      modelName,
      hasToolsCapability: true,
      hasLateSystemTemplateBug: templateAnalysis.hasLateSystemBug,
      lateSystemMessageOk,
      madeValidToolCall: true,
      toolCallName: name,
      toolCallArgs: args,
      thinkEnabled,
      durationMs,
      reason: `Passed in ${(durationMs / 1000).toFixed(1)}s (${modeNote}): called read_file("${pathArg}")${lateNote}.`,
    };
  } catch (err) {
    const detail =
      err instanceof OllamaError ? err.message : err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      modelName,
      hasToolsCapability: false,
      hasLateSystemTemplateBug: false,
      lateSystemMessageOk: null,
      madeValidToolCall: false,
      toolCallName: null,
      toolCallArgs: null,
      thinkEnabled,
      durationMs: Date.now() - started,
      reason: `Check failed: ${detail}`,
    };
  }
}
