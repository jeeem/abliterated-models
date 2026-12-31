import { compactChatHistory } from "./context-compact";
import { validateOllamaBaseUrl } from "./url-guard";
import {
  WorkspaceFileWriter,
  WorkspaceToolDefinition,
  executeWorkspaceTool,
  getWorkspaceToolDefinitions,
} from "./workspace-tools";

export interface ChatToolCall {
  function: {
    name: string;
    arguments: Record<string, unknown> | string;
  };
}

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  tool_calls?: ChatToolCall[];
}

export interface ActiveFileContext {
  relPath: string;
  languageId?: string;
  selection?: string;
  selectionRange?: string;
  snippet?: string;
}

export interface ToolCallEvent {
  id: string;
  name: string;
  args: Record<string, unknown>;
  status: "running" | "done" | "error";
  summary: string;
  output?: string;
  touchedFile?: string;
}

export interface ChatRunOptions {
  baseUrl: string;
  model: string;
  messages: ChatMessage[];
  workspaceRoot: string | null;
  allowEdits: boolean;
  think?: boolean;
  numCtx?: number;
  maxToolRounds?: number;
  activeFile?: ActiveFileContext | null;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  writer?: WorkspaceFileWriter;
  onToken?: (token: string) => void;
  onThinkingToken?: (token: string) => void;
  onToolCall?: (event: ToolCallEvent) => void;
  onRoundStart?: (round: number) => void;
}

export interface ChatRunResult {
  assistantText: string;
  messages: ChatMessage[];
  toolCalls: ToolCallEvent[];
  rounds: number;
  aborted: boolean;
}

interface StreamChunk {
  message?: {
    role?: string;
    content?: unknown;
    thinking?: string;
    tool_calls?: ChatToolCall[];
  };
  done?: boolean;
  error?: string;
}

export function buildCodingSystemPrompt(
  workspaceRoot: string | null,
  allowEdits: boolean,
  activeFile?: ActiveFileContext | null
): string {
  const lines: string[] = [
    "You are a local coding assistant running directly on the user's machine via Ollama.",
    "Be concise, accurate, and direct. Cite exact file paths and line numbers when discussing code.",
  ];

  if (workspaceRoot) {
    lines.push(
      allowEdits
        ? "You have workspace tools: list_files, search_files, read_file, edit_file, and write_file. Always inspect files with read_file or search_files before guessing or editing. Make clean, minimal edits."
        : "You have read-only workspace tools: list_files, search_files, and read_file. Always inspect the codebase before answering. File edits are currently turned off."
    );
  } else {
    lines.push("No workspace folder is currently open. Answer general coding questions directly.");
  }

  if (activeFile && activeFile.relPath) {
    lines.push(`Active editor file: ${activeFile.relPath}${activeFile.languageId ? ` (${activeFile.languageId})` : ""}`);
    if (activeFile.selection) {
      const rangeLabel = activeFile.selectionRange ? ` (${activeFile.selectionRange})` : "";
      lines.push(`Selected code${rangeLabel}:\n\`\`\`\n${activeFile.selection.slice(0, 6000)}\n\`\`\``);
    } else if (activeFile.snippet) {
      lines.push(`Visible excerpt of ${activeFile.relPath}:\n\`\`\`\n${activeFile.snippet.slice(0, 4000)}\n\`\`\``);
    }
  }

  return lines.join("\n\n");
}

function stringifyStreamContent(raw: unknown): string {
  if (typeof raw === "string") return raw;
  if (raw == null) return "";
  if (Array.isArray(raw)) {
    return raw
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object" && "text" in part && typeof (part as { text?: unknown }).text === "string") {
          return (part as { text: string }).text;
        }
        return "";
      })
      .join("");
  }
  return "";
}

function normalizeArgs(raw: Record<string, unknown> | string | undefined): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  return raw;
}

async function streamOneChatTurn(
  baseUrl: string,
  payload: {
    model: string;
    messages: ChatMessage[];
    tools?: WorkspaceToolDefinition[];
    stream: true;
    think: boolean;
    options: { num_ctx: number; temperature: number };
  },
  fetchImpl: typeof fetch,
  signal?: AbortSignal,
  onToken?: (token: string) => void,
  onThinkingToken?: (token: string) => void
): Promise<{ content: string; toolCalls: ChatToolCall[]; aborted: boolean }> {
  let response: Response;
  try {
    response = await fetchImpl(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal,
    });
  } catch (err) {
    if (signal?.aborted || (err instanceof Error && err.name === "AbortError")) {
      return { content: "", toolCalls: [], aborted: true };
    }
    const detail = err instanceof Error ? err.message : String(err);
    throw new Error(`Could not reach Ollama at ${baseUrl}. Start Ollama and try again. (${detail})`);
  }

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`Ollama returned HTTP ${response.status}${body ? `: ${body.slice(0, 300)}` : ""}`);
  }

  if (!response.body) {
    const text = await response.text();
    const parsed = JSON.parse(text) as StreamChunk;
    const content = stringifyStreamContent(parsed.message?.content);
    if (content && onToken) onToken(content);
    return { content, toolCalls: parsed.message?.tool_calls ?? [], aborted: false };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let content = "";
  const toolCalls: ChatToolCall[] = [];

  try {
    while (true) {
      if (signal?.aborted) {
        try {
          await reader.cancel();
        } catch {
          // ignore cancel errors
        }
        return { content, toolCalls, aborted: true };
      }
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;
        let chunk: StreamChunk;
        try {
          chunk = JSON.parse(line) as StreamChunk;
        } catch {
          continue;
        }
        if (chunk.error) {
          throw new Error(`Ollama error: ${chunk.error}`);
        }
        const msg = chunk.message;
        if (msg) {
          if (msg.thinking && onThinkingToken) {
            onThinkingToken(msg.thinking);
          }
          const piece = stringifyStreamContent(msg.content);
          if (piece) {
            content += piece;
            if (onToken) onToken(piece);
          }
          if (Array.isArray(msg.tool_calls) && msg.tool_calls.length > 0) {
            for (const tc of msg.tool_calls) {
              toolCalls.push(tc);
            }
          }
        }
      }
    }

    const tail = buffer.trim();
    if (tail) {
      try {
        const chunk = JSON.parse(tail) as StreamChunk;
        if (chunk.error) throw new Error(`Ollama error: ${chunk.error}`);
        const tailPiece = stringifyStreamContent(chunk.message?.content);
        if (tailPiece) {
          content += tailPiece;
          if (onToken) onToken(tailPiece);
        }
        if (Array.isArray(chunk.message?.tool_calls)) {
          for (const tc of chunk.message.tool_calls) {
            toolCalls.push(tc);
          }
        }
      } catch (err) {
        if (err instanceof Error && err.message.startsWith("Ollama error:")) {
          throw err;
        }
      }
    }
  } catch (err) {
    if (signal?.aborted || (err instanceof Error && err.name === "AbortError")) {
      return { content, toolCalls, aborted: true };
    }
    throw err;
  }

  return { content, toolCalls, aborted: false };
}

export async function runChatTurn(options: ChatRunOptions): Promise<ChatRunResult> {
  const urlCheck = validateOllamaBaseUrl(options.baseUrl);
  if (!urlCheck.valid || !urlCheck.normalizedUrl) {
    throw new Error(urlCheck.error ?? "Invalid Ollama base URL.");
  }
  const baseUrl = urlCheck.normalizedUrl;
  const fetchImpl = options.fetchImpl ?? fetch;
  const numCtx = options.numCtx ?? 32768;
  const think = options.think ?? false;
  const maxToolRounds = Math.max(1, Math.min(12, options.maxToolRounds ?? 8));

  const systemPrompt = buildCodingSystemPrompt(
    options.workspaceRoot,
    options.allowEdits,
    options.activeFile
  );

  const nonSystemHistory = options.messages.filter((m) => m.role !== "system");
  const workingMessages: ChatMessage[] = [
    { role: "system", content: systemPrompt },
    ...nonSystemHistory,
  ];

  const tools = options.workspaceRoot
    ? getWorkspaceToolDefinitions({ allowEdits: options.allowEdits })
    : undefined;

  const allToolEvents: ToolCallEvent[] = [];
  let finalText = "";
  let rounds = 0;

  for (let round = 1; round <= maxToolRounds; round++) {
    rounds = round;
    if (options.onRoundStart) options.onRoundStart(round);

    const compacted = compactChatHistory(workingMessages, { numCtx });
    const turn = await streamOneChatTurn(
      baseUrl,
      {
        model: options.model,
        messages: compacted.messages,
        tools,
        stream: true,
        think,
        options: {
          num_ctx: numCtx,
          temperature: 0.2,
        },
      },
      fetchImpl,
      options.signal,
      options.onToken,
      options.onThinkingToken
    );

    if (turn.aborted) {
      if (turn.content) {
        finalText = turn.content;
        workingMessages.push({ role: "assistant", content: turn.content });
      }
      return {
        assistantText: finalText,
        messages: workingMessages.slice(1),
        toolCalls: allToolEvents,
        rounds,
        aborted: true,
      };
    }

    if (turn.toolCalls.length === 0) {
      finalText = turn.content;
      workingMessages.push({ role: "assistant", content: turn.content });
      return {
        assistantText: finalText,
        messages: workingMessages.slice(1),
        toolCalls: allToolEvents,
        rounds,
        aborted: false,
      };
    }

    workingMessages.push({
      role: "assistant",
      content: turn.content,
      tool_calls: turn.toolCalls,
    });

    for (let idx = 0; idx < turn.toolCalls.length; idx++) {
      if (options.signal?.aborted) {
        return {
          assistantText: finalText,
          messages: workingMessages.slice(1),
          toolCalls: allToolEvents,
          rounds,
          aborted: true,
        };
      }
      const tc = turn.toolCalls[idx];
      const name = tc.function?.name ?? "unknown";
      const args = normalizeArgs(tc.function?.arguments);
      const eventId = `r${round}-t${idx}`;

      const runningEvent: ToolCallEvent = {
        id: eventId,
        name,
        args,
        status: "running",
        summary: `Running ${name}...`,
      };
      if (options.onToolCall) options.onToolCall(runningEvent);

      const res = await executeWorkspaceTool(options.workspaceRoot, name, args, {
        allowEdits: options.allowEdits,
        writer: options.writer,
      });

      const doneEvent: ToolCallEvent = {
        id: eventId,
        name,
        args,
        status: res.ok ? "done" : "error",
        summary: res.summary,
        output: res.output,
        touchedFile: res.touchedFile,
      };
      allToolEvents.push(doneEvent);
      if (options.onToolCall) options.onToolCall(doneEvent);

      workingMessages.push({
        role: "tool",
        content: res.output,
      });
    }
  }

  return {
    assistantText: finalText || "Reached maximum tool rounds for this turn.",
    messages: workingMessages.slice(1),
    toolCalls: allToolEvents,
    rounds,
    aborted: false,
  };
}
