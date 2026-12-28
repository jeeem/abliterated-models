import type { ChatMessage } from "./chat-engine";

export interface CompactChatOptions {
  /** Model context window size in tokens (defaults to 32768). */
  numCtx?: number;
  /** Fraction of numCtx reserved for prompt history (defaults to 0.75). */
  budgetRatio?: number;
  /** Explicit token budget override; when provided, overrides numCtx * budgetRatio. */
  maxTokens?: number;
  /** Number of most recent user turns (and their tool results) to keep untouched in Pass 1 (defaults to 2). */
  keepRecentUserTurns?: number;
  /** Character threshold above which older tool outputs are compacted in Pass 1 (defaults to 300). */
  toolOutputMaxChars?: number;
}

export interface CompactChatResult {
  messages: ChatMessage[];
  compactedToolOutputs: number;
  droppedTurns: number;
  estimatedTokensBefore: number;
  estimatedTokensAfter: number;
}

/**
 * Estimates tokens for a single chat message using Math.ceil(chars / 4) across
 * message content and any tool call names and arguments.
 */
export function estimateMessageTokens(msg: ChatMessage): number {
  let chars = typeof msg.content === "string" ? msg.content.length : 0;
  if (Array.isArray(msg.tool_calls)) {
    for (const tc of msg.tool_calls) {
      const fn = tc?.function;
      if (!fn) continue;
      if (typeof fn.name === "string") {
        chars += fn.name.length;
      }
      if (typeof fn.arguments === "string") {
        chars += fn.arguments.length;
      } else if (fn.arguments && typeof fn.arguments === "object") {
        try {
          chars += JSON.stringify(fn.arguments).length;
        } catch {
          // ignore unserializable arguments
        }
      }
    }
  }
  return Math.ceil(chars / 4);
}

/**
 * Estimates total tokens across a sequence of chat messages.
 */
export function estimateChatTokens(messages: readonly ChatMessage[]): number {
  let total = 0;
  for (const msg of messages) {
    total += estimateMessageTokens(msg);
  }
  return total;
}

function formatCompactedToolNotice(originalChars: number): string {
  const formatted = originalChars.toLocaleString("en-US");
  return `[Earlier tool output compacted: ${formatted} chars. Re-read the file if you need exact lines again.]`;
}

function formatTrimmedRecap(droppedTurns: number): ChatMessage {
  const noun = droppedTurns === 1 ? "turn was" : "turns were";
  return {
    role: "system",
    content: `[Earlier conversation trimmed to fit context window: ${droppedTurns} earlier ${noun} omitted. Focus on the active workspace files and recent turns below.]`,
  };
}

function groupNonSystemTurns(messages: readonly ChatMessage[]): ChatMessage[][] {
  const groups: ChatMessage[][] = [];
  let current: ChatMessage[] = [];

  for (const msg of messages) {
    if (msg.role === "user") {
      if (current.length > 0) {
        groups.push(current);
      }
      current = [{ ...msg }];
    } else {
      current.push({ ...msg });
    }
  }
  if (current.length > 0) {
    groups.push(current);
  }
  return groups;
}

function assembleMessages(
  systemPrompt: ChatMessage | null,
  droppedTurns: number,
  groups: readonly ChatMessage[][]
): ChatMessage[] {
  const out: ChatMessage[] = [];
  if (systemPrompt) {
    out.push(systemPrompt);
  }
  if (droppedTurns > 0) {
    out.push(formatTrimmedRecap(droppedTurns));
  }
  for (const group of groups) {
    for (const msg of group) {
      out.push(msg);
    }
  }
  return out;
}

/**
 * Pure, deterministic context compactor for long ongoing codebase chats.
 *
 * Pass 1: Keeps the most recent user turns (default 2) intact and replaces older
 * bulky tool outputs (>300 chars) with a crisp 1-line notice.
 *
 * Pass 2: If still over budget, drops the oldest non-system turn groups while
 * always preserving the leading system prompt, a compact recap note, and the
 * newest turn(s).
 */
export function compactChatHistory(
  messages: readonly ChatMessage[],
  options: CompactChatOptions = {}
): CompactChatResult {
  const numCtx = Math.max(512, Math.floor(options.numCtx ?? 32768));
  const rawRatio = options.budgetRatio ?? 0.75;
  const budgetRatio = Math.min(0.95, Math.max(0.2, rawRatio));
  const budget = Math.max(
    128,
    Math.floor(options.maxTokens ?? numCtx * budgetRatio)
  );
  const keepRecentUserTurns = Math.max(1, Math.floor(options.keepRecentUserTurns ?? 2));
  const toolOutputMaxChars = Math.max(64, Math.floor(options.toolOutputMaxChars ?? 300));

  const estimatedTokensBefore = estimateChatTokens(messages);
  if (estimatedTokensBefore <= budget || messages.length === 0) {
    return {
      messages: messages.map((m) => ({ ...m })),
      compactedToolOutputs: 0,
      droppedTurns: 0,
      estimatedTokensBefore,
      estimatedTokensAfter: estimatedTokensBefore,
    };
  }

  const hasLeadingSystem = messages[0].role === "system";
  const systemPrompt: ChatMessage | null = hasLeadingSystem ? { ...messages[0] } : null;
  const rest = hasLeadingSystem ? messages.slice(1) : messages.slice(0);
  const groups = groupNonSystemTurns(rest);

  let compactedToolOutputs = 0;
  let droppedTurns = 0;

  // Pass 1: Shrink bulky tool outputs in older turn groups while keeping recent turns intact.
  const protectedStart = Math.max(0, groups.length - keepRecentUserTurns);
  for (let g = 0; g < protectedStart; g++) {
    const group = groups[g];
    for (let i = 0; i < group.length; i++) {
      const msg = group[i];
      if (msg.role === "tool" && msg.content.length > toolOutputMaxChars) {
        group[i] = {
          ...msg,
          content: formatCompactedToolNotice(msg.content.length),
        };
        compactedToolOutputs++;
      }
    }
  }

  let candidate = assembleMessages(systemPrompt, droppedTurns, groups);
  let estimatedTokensAfter = estimateChatTokens(candidate);

  if (estimatedTokensAfter <= budget) {
    return {
      messages: candidate,
      compactedToolOutputs,
      droppedTurns,
      estimatedTokensBefore,
      estimatedTokensAfter,
    };
  }

  // Pass 2: Drop oldest non-system turn groups while always keeping the system prompt,
  // a single recap note, and at least the newest turn group.
  while (estimatedTokensAfter > budget && groups.length > 1) {
    groups.shift();
    droppedTurns++;
    candidate = assembleMessages(systemPrompt, droppedTurns, groups);
    estimatedTokensAfter = estimateChatTokens(candidate);
  }

  // Safeguard: If a single active turn still exceeds budget because of multiple huge
  // tool dumps inside the same turn, compact its older tool dumps (keeping the latest one).
  if (estimatedTokensAfter > budget && groups.length === 1) {
    const activeGroup = groups[0];
    let lastToolIdx = -1;
    for (let i = activeGroup.length - 1; i >= 0; i--) {
      if (activeGroup[i].role === "tool") {
        lastToolIdx = i;
        break;
      }
    }
    for (let i = 0; i < lastToolIdx && estimatedTokensAfter > budget; i++) {
      const msg = activeGroup[i];
      if (msg.role === "tool" && msg.content.length > toolOutputMaxChars) {
        activeGroup[i] = {
          ...msg,
          content: formatCompactedToolNotice(msg.content.length),
        };
        compactedToolOutputs++;
        candidate = assembleMessages(systemPrompt, droppedTurns, groups);
        estimatedTokensAfter = estimateChatTokens(candidate);
      }
    }
  }

  return {
    messages: candidate,
    compactedToolOutputs,
    droppedTurns,
    estimatedTokensBefore,
    estimatedTokensAfter,
  };
}
