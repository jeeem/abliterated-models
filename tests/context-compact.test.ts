import { describe, it } from "node:test";
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import {
  compactChatHistory,
  estimateChatTokens,
} from "../src/core/context-compact";
import { ChatMessage, runChatTurn } from "../src/core/chat-engine";
import { validateExtensionSettings } from "../src/core/settings-validate";

const ROOT = path.resolve(__dirname, "..", "..");

function makeLongText(prefix: string, chars: number): string {
  return prefix + "x".repeat(Math.max(0, chars - prefix.length));
}

describe("context-compact: automatic history compaction for long conversations", () => {
  it("passes short conversations through untouched", () => {
    const messages: ChatMessage[] = [
      { role: "system", content: "You are a local coding assistant." },
      { role: "user", content: "What does index.ts do?" },
      { role: "assistant", content: "It exports the main entry point." },
    ];

    const res = compactChatHistory(messages, { numCtx: 32768 });
    assert.equal(res.compactedToolOutputs, 0);
    assert.equal(res.droppedTurns, 0);
    assert.equal(res.estimatedTokensBefore, res.estimatedTokensAfter);
    assert.deepEqual(res.messages, messages);
  });

  it("Pass 1: compacts older bulky tool outputs first while keeping recent 2 user turns intact", () => {
    const oldBulkTool = makeLongText("OLD_FILE_DUMP:", 2400);
    const recentTool1 = makeLongText("RECENT_TOOL_1:", 900);
    const recentTool2 = makeLongText("RECENT_TOOL_2:", 900);

    const messages: ChatMessage[] = [
      { role: "system", content: "System prompt." },
      // Turn 1 (old)
      { role: "user", content: "Read src/old.ts" },
      {
        role: "assistant",
        content: "",
        tool_calls: [{ function: { name: "read_file", arguments: { path: "src/old.ts" } } }],
      },
      { role: "tool", content: oldBulkTool },
      { role: "assistant", content: "Reviewed src/old.ts." },
      // Turn 2 (recent - 2nd from end)
      { role: "user", content: "Read src/mid.ts" },
      {
        role: "assistant",
        content: "",
        tool_calls: [{ function: { name: "read_file", arguments: { path: "src/mid.ts" } } }],
      },
      { role: "tool", content: recentTool1 },
      { role: "assistant", content: "Reviewed src/mid.ts." },
      // Turn 3 (recent - newest)
      { role: "user", content: "Read src/new.ts" },
      {
        role: "assistant",
        content: "",
        tool_calls: [{ function: { name: "read_file", arguments: { path: "src/new.ts" } } }],
      },
      { role: "tool", content: recentTool2 },
    ];

    // Budget sits below full size (~1150 tokens) but above size after compacting oldBulkTool (~600 tokens)
    const res = compactChatHistory(messages, { maxTokens: 750 });
    assert.equal(res.compactedToolOutputs, 1);
    assert.equal(res.droppedTurns, 0);
    assert.ok(res.estimatedTokensAfter <= 750, `Expected <= 750 tokens, got ${res.estimatedTokensAfter}`);

    // Old tool output is replaced with crisp 1-line notice
    const toolMsgs = res.messages.filter((m) => m.role === "tool");
    assert.equal(toolMsgs.length, 3);
    assert.ok(toolMsgs[0].content.startsWith("[Earlier tool output compacted: 2,400 chars."));
    // Recent 2 turns keep their full tool outputs
    assert.equal(toolMsgs[1].content, recentTool1);
    assert.equal(toolMsgs[2].content, recentTool2);
  });

  it("Pass 2: drops oldest turns while preserving system prompt, recap note, and newest turns under budget", () => {
    const messages: ChatMessage[] = [
      { role: "system", content: "Core system prompt." },
    ];
    for (let t = 1; t <= 8; t++) {
      messages.push({ role: "user", content: makeLongText(`Turn ${t} question: `, 400) });
      messages.push({ role: "assistant", content: makeLongText(`Turn ${t} answer: `, 400) });
    }

    const res = compactChatHistory(messages, { maxTokens: 500 });
    assert.ok(res.droppedTurns >= 5, `Expected at least 5 dropped turns, got ${res.droppedTurns}`);
    assert.ok(res.estimatedTokensAfter <= 500, `Expected <= 500 tokens, got ${res.estimatedTokensAfter}`);
    assert.equal(res.messages[0].role, "system");
    assert.equal(res.messages[0].content, "Core system prompt.");
    assert.equal(res.messages[1].role, "system");
    assert.ok(res.messages[1].content.includes("Earlier conversation trimmed"));
    assert.ok(res.messages[1].content.includes(String(res.droppedTurns)));
    // Newest turn is preserved
    const joined = res.messages.map((m) => m.content).join("\n");
    assert.ok(joined.includes("Turn 8 question:"));
    assert.ok(joined.includes("Turn 8 answer:"));
    assert.ok(!joined.includes("Turn 1 question:"));
  });

  it("wires automatic compaction into runChatTurn before calling Ollama /api/chat", async () => {
    const sentPayloads: { messages: ChatMessage[] }[] = [];
    const fakeFetch: typeof fetch = (async (_url: unknown, init?: RequestInit) => {
      if (init?.body && typeof init.body === "string") {
        sentPayloads.push(JSON.parse(init.body) as { messages: ChatMessage[] });
      }
      const chunk = JSON.stringify({
        message: { role: "assistant", content: "Still fast and sharp." },
        done: true,
      }) + "\n";
      return new Response(chunk, {
        status: 200,
        headers: { "Content-Type": "application/x-ndjson" },
      });
    }) as typeof fetch;

    const hugeHistory: ChatMessage[] = [];
    for (let t = 1; t <= 6; t++) {
      hugeHistory.push({ role: "user", content: `Inspect file ${t}` });
      hugeHistory.push({
        role: "assistant",
        content: "",
        tool_calls: [{ function: { name: "read_file", arguments: { path: `src/f${t}.ts` } } }],
      });
      hugeHistory.push({ role: "tool", content: makeLongText(`FILE_${t}:`, 3000) });
      hugeHistory.push({ role: "assistant", content: `Done reading file ${t}.` });
    }
    hugeHistory.push({ role: "user", content: "Now summarize what we found." });

    const res = await runChatTurn({
      baseUrl: "http://127.0.0.1:11434",
      model: "test-model",
      messages: hugeHistory,
      workspaceRoot: null,
      allowEdits: true,
      numCtx: 2048,
      fetchImpl: fakeFetch,
    });

    assert.equal(res.assistantText, "Still fast and sharp.");
    assert.equal(sentPayloads.length, 1);
    const sentTokens = estimateChatTokens(sentPayloads[0].messages);
    assert.ok(sentTokens <= Math.floor(2048 * 0.75), `Sent tokens ${sentTokens} exceeded 75% of 2048`);
    assert.equal(sentPayloads[0].messages[0].role, "system");
  });
});

describe("streamlined chat composer and VS Code chat settings", () => {
  it("removes all composer checkboxes from src/chat-panel.ts and reads live VS Code settings", () => {
    const src = fs.readFileSync(path.join(ROOT, "src", "chat-panel.ts"), "utf8");
    assert.ok(!src.includes('type="checkbox"'), "src/chat-panel.ts must not contain any composer checkboxes");
    assert.ok(!src.includes("composer-options"), "src/chat-panel.ts must not render composer-options");
    assert.ok(src.includes('getConfiguration("abliteratedModels")'), "src/chat-panel.ts must read abliteratedModels configuration");
    assert.ok(src.includes('"chat.includeActiveFile"'), "src/chat-panel.ts must read chat.includeActiveFile");
    assert.ok(src.includes('"chat.allowFileEdits"'), "src/chat-panel.ts must read chat.allowFileEdits");
    assert.ok(src.includes('"chat.enableThinking"'), "src/chat-panel.ts must read chat.enableThinking");
  });

  it("declares chat settings with expected defaults in package.json and validates them", () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
    const props = pkg.contributes?.configuration?.properties ?? {};

    assert.equal(props["abliteratedModels.chat.includeActiveFile"]?.type, "boolean");
    assert.equal(props["abliteratedModels.chat.includeActiveFile"]?.default, true);

    assert.equal(props["abliteratedModels.chat.allowFileEdits"]?.type, "boolean");
    assert.equal(props["abliteratedModels.chat.allowFileEdits"]?.default, true);

    assert.equal(props["abliteratedModels.chat.enableThinking"]?.type, "boolean");
    assert.equal(props["abliteratedModels.chat.enableThinking"]?.default, false);

    const def = validateExtensionSettings({});
    assert.equal(def.settings.chatIncludeActiveFile, true);
    assert.equal(def.settings.chatAllowFileEdits, true);
    assert.equal(def.settings.chatEnableThinking, false);

    const custom = validateExtensionSettings({
      chat: { includeActiveFile: false, allowFileEdits: false, enableThinking: true },
    });
    assert.equal(custom.settings.chatIncludeActiveFile, false);
    assert.equal(custom.settings.chatAllowFileEdits, false);
    assert.equal(custom.settings.chatEnableThinking, true);
    assert.equal(custom.hadCorrections, false);

    const bad = validateExtensionSettings({
      chatIncludeActiveFile: "yes",
      chatAllowFileEdits: 1,
      chatEnableThinking: "no",
    });
    assert.equal(bad.settings.chatIncludeActiveFile, true);
    assert.equal(bad.settings.chatAllowFileEdits, true);
    assert.equal(bad.settings.chatEnableThinking, false);
    assert.equal(bad.hadCorrections, true);
    assert.equal(bad.warnings.length, 3);
  });
});
