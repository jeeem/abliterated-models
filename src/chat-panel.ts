import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import {
  ActiveFileContext,
  ChatMessage,
  ToolCallEvent,
  runChatTurn,
} from "./core/chat-engine";
import { renderSafeMarkdown } from "./core/chat-markdown";
import { WorkspaceFileWriter } from "./core/workspace-tools";
import { OllamaClient } from "./ollama";
import { ensureOllamaReady } from "./ollama-runtime";

export interface ChatPanelDeps {
  extensionUri: vscode.Uri;
  getClient: () => OllamaClient;
  getDefaultContext: () => number;
  getActiveModel: () => string | undefined;
  setActiveModel: (modelName: string) => Promise<void>;
  getPreferFastMode: () => boolean;
  getRuntimeDir: () => string;
}

interface IncomingWebviewMessage {
  type: "ready" | "send" | "stop" | "newChat" | "copyCode" | "switchModel" | "openFile" | "openSettings";
  text?: string;
  relPath?: string;
}

export class AbliteratedChatPanel {
  private static current: AbliteratedChatPanel | undefined;

  private readonly panel: vscode.WebviewPanel;
  private readonly deps: ChatPanelDeps;
  private readonly disposables: vscode.Disposable[] = [];

  private history: ChatMessage[] = [];
  private currentAbort: AbortController | null = null;
  private resolvedModel: string | null = null;
  private isBusy = false;

  public static async createOrShow(deps: ChatPanelDeps): Promise<AbliteratedChatPanel> {
    if (AbliteratedChatPanel.current) {
      AbliteratedChatPanel.current.panel.reveal(vscode.ViewColumn.Beside);
      await AbliteratedChatPanel.current.syncHeaderState();
      return AbliteratedChatPanel.current;
    }

    const panel = vscode.window.createWebviewPanel(
      "abliteratedModels.chat",
      "Abliterated Chat",
      { viewColumn: vscode.ViewColumn.Beside, preserveFocus: false },
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [deps.extensionUri],
      }
    );

    const instance = new AbliteratedChatPanel(panel, deps);
    AbliteratedChatPanel.current = instance;
    await instance.syncHeaderState();
    return instance;
  }

  public static notifyModelChanged(modelName?: string): void {
    if (!AbliteratedChatPanel.current) return;
    if (modelName) {
      AbliteratedChatPanel.current.resolvedModel = modelName;
    }
    void AbliteratedChatPanel.current.syncHeaderState();
  }

  private constructor(panel: vscode.WebviewPanel, deps: ChatPanelDeps) {
    this.panel = panel;
    this.deps = deps;
    this.panel.webview.html = AbliteratedChatPanel.buildHtml(this.panel.webview);

    this.disposables.push(
      this.panel.onDidDispose(() => this.dispose()),
      this.panel.webview.onDidReceiveMessage((msg: IncomingWebviewMessage) => {
        void this.handleMessage(msg);
      }),
      vscode.workspace.onDidChangeWorkspaceFolders(() => {
        void this.syncHeaderState();
      }),
      vscode.window.onDidChangeActiveTextEditor(() => {
        void this.syncHeaderState();
      })
    );
  }

  public dispose(): void {
    if (this.currentAbort) {
      this.currentAbort.abort();
      this.currentAbort = null;
    }
    if (AbliteratedChatPanel.current === this) {
      AbliteratedChatPanel.current = undefined;
    }
    while (this.disposables.length > 0) {
      const d = this.disposables.pop();
      try {
        d?.dispose();
      } catch {
        // ignore dispose errors
      }
    }
  }

  private getWorkspaceRoot(): { root: string; name: string } | null {
    const folders = vscode.workspace.workspaceFolders;
    if (!folders || folders.length === 0) return null;
    return { root: folders[0].uri.fsPath, name: folders[0].name };
  }

  private getActiveFileContext(workspaceRoot: string | null): ActiveFileContext | null {
    const editor = vscode.window.activeTextEditor;
    if (!editor || editor.document.uri.scheme !== "file") return null;
    const fsPath = editor.document.uri.fsPath;
    let relPath = path.basename(fsPath);
    if (workspaceRoot) {
      const rel = path.relative(workspaceRoot, fsPath);
      if (rel && !rel.startsWith("..") && !path.isAbsolute(rel)) {
        relPath = rel.split(path.sep).join("/");
      }
    }

    const sel = editor.selection;
    const hasSelection = !sel.isEmpty;
    const selection = hasSelection ? editor.document.getText(sel) : undefined;
    const selectionRange = hasSelection
      ? `lines ${sel.start.line + 1}-${sel.end.line + 1}`
      : undefined;

    let snippet: string | undefined;
    if (!hasSelection) {
      const maxLine = Math.min(editor.document.lineCount, 120);
      const range = new vscode.Range(0, 0, Math.max(0, maxLine - 1), 1000);
      snippet = editor.document.getText(range);
    }

    return {
      relPath,
      languageId: editor.document.languageId,
      selection,
      selectionRange,
      snippet,
    };
  }

  private async resolveModel(): Promise<{ model: string | null; ollamaRunning: boolean; note?: string }> {
    const explicit = this.deps.getActiveModel();
    const client = this.deps.getClient();
    try {
      const runtime = await ensureOllamaReady({
        baseUrl: client.baseUrl,
        runtimeDir: this.deps.getRuntimeDir(),
        allowInstall: false,
        waitMs: 8000,
      });
      if (!runtime.ok) {
        this.resolvedModel = explicit ?? null;
        return {
          model: explicit ?? null,
          ollamaRunning: false,
          note: "Local runtime is not ready. Use 1-Click Install & Start in the Abliterated Models sidebar.",
        };
      }
      const tags = await client.listTags();
      if (tags.length === 0) {
        this.resolvedModel = null;
        return {
          model: null,
          ollamaRunning: true,
          note: "No Ollama models installed yet. Use 1-Click Install in the Abliterated Models sidebar.",
        };
      }
      if (explicit) {
        const found = tags.find(
          (t) => t.name === explicit || t.name === `${explicit}:latest` || t.name.replace(/:latest$/, "") === explicit.replace(/:latest$/, "")
        );
        if (found) {
          this.resolvedModel = found.name;
          return { model: found.name, ollamaRunning: true };
        }
      }
      const preferred =
        tags.find((t) => t.name.startsWith("abliterated-")) ?? tags[0];
      this.resolvedModel = preferred.name;
      await this.deps.setActiveModel(preferred.name);
      return { model: preferred.name, ollamaRunning: true };
    } catch {
      this.resolvedModel = explicit ?? null;
      return {
        model: explicit ?? null,
        ollamaRunning: false,
        note: "Local runtime is not ready. Use 1-Click Install & Start in the Abliterated Models sidebar.",
      };
    }
  }

  private async syncHeaderState(): Promise<void> {
    const ws = this.getWorkspaceRoot();
    const resolved = await this.resolveModel();
    const activeFile = this.getActiveFileContext(ws?.root ?? null);
    void this.panel.webview.postMessage({
      type: "header",
      model: resolved.model,
      ollamaRunning: resolved.ollamaRunning,
      note: resolved.note ?? "",
      workspaceName: ws ? ws.name : "No folder open",
      activeFileRelPath: activeFile?.relPath ?? "",
      busy: this.isBusy,
    });
  }

  private createVscodeWriter(): WorkspaceFileWriter {
    return {
      async writeFile(absPath: string, content: string): Promise<void> {
        const uri = vscode.Uri.file(absPath);
        const openDoc = vscode.workspace.textDocuments.find(
          (doc) => doc.uri.fsPath === absPath
        );
        if (openDoc) {
          const lastLine = Math.max(0, openDoc.lineCount - 1);
          const fullRange = new vscode.Range(
            new vscode.Position(0, 0),
            openDoc.lineAt(lastLine).range.end
          );
          const edit = new vscode.WorkspaceEdit();
          edit.replace(uri, fullRange, content);
          const applied = await vscode.workspace.applyEdit(edit);
          if (applied) {
            await openDoc.save();
            return;
          }
        }
        fs.mkdirSync(path.dirname(absPath), { recursive: true });
        await vscode.workspace.fs.writeFile(uri, Buffer.from(content, "utf8"));
      },
    };
  }

  private async handleMessage(msg: IncomingWebviewMessage): Promise<void> {
    switch (msg.type) {
      case "ready":
        await this.syncHeaderState();
        return;

      case "newChat":
        if (this.currentAbort) {
          this.currentAbort.abort();
          this.currentAbort = null;
        }
        this.isBusy = false;
        this.history = [];
        void this.panel.webview.postMessage({ type: "cleared" });
        await this.syncHeaderState();
        return;

      case "stop":
        if (this.currentAbort) {
          this.currentAbort.abort();
          this.currentAbort = null;
        }
        return;

      case "copyCode":
        if (typeof msg.text === "string") {
          await vscode.env.clipboard.writeText(msg.text);
        }
        return;

      case "switchModel":
        await vscode.commands.executeCommand("abliteratedModels.switchModel");
        await this.syncHeaderState();
        return;

      case "openFile": {
        const ws = this.getWorkspaceRoot();
        if (ws && msg.relPath) {
          const target = path.resolve(ws.root, msg.relPath);
          const rel = path.relative(ws.root, target);
          if (!rel.startsWith("..") && !path.isAbsolute(rel) && fs.existsSync(target)) {
            const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(target));
            await vscode.window.showTextDocument(doc, vscode.ViewColumn.One, true);
          }
        }
        return;
      }

      case "openSettings":
        await vscode.commands.executeCommand("workbench.action.openSettings", "abliteratedModels.chat");
        return;

      case "send": {
        const prompt = (msg.text ?? "").trim();
        if (!prompt || this.isBusy) return;
        const cfg = vscode.workspace.getConfiguration("abliteratedModels");
        const includeActiveFile = cfg.get<boolean>("chat.includeActiveFile", true);
        const allowEdits = cfg.get<boolean>("chat.allowFileEdits", true);
        const think = cfg.get<boolean>("chat.enableThinking", false);
        await this.runUserPrompt(prompt, includeActiveFile, allowEdits, think);
        return;
      }
    }
  }

  private async runUserPrompt(
    prompt: string,
    includeActiveFile: boolean,
    allowEdits: boolean,
    think: boolean
  ): Promise<void> {
    const resolved = await this.resolveModel();
    if (!resolved.ollamaRunning || !resolved.model) {
      void this.panel.webview.postMessage({
        type: "error",
        message: resolved.note ?? "No local model is ready. Start Ollama and install a model from the sidebar.",
      });
      return;
    }

    const ws = this.getWorkspaceRoot();
    const activeFile = includeActiveFile ? this.getActiveFileContext(ws?.root ?? null) : null;
    const messageId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    this.history.push({ role: "user", content: prompt });
    this.isBusy = true;
    const abort = new AbortController();
    this.currentAbort = abort;

    void this.panel.webview.postMessage({
      type: "turnStart",
      messageId,
      userText: prompt,
      model: resolved.model,
    });

    let streamedText = "";
    let lastRenderAt = 0;

    const flushRender = (force: boolean) => {
      const now = Date.now();
      if (!force && now - lastRenderAt < 65) return;
      lastRenderAt = now;
      let html = "";
      try {
        html = renderSafeMarkdown(streamedText);
      } catch {
        html = `<pre class="assistant-fallback">${streamedText
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")}</pre>`;
      }
      void this.panel.webview.postMessage({
        type: "assistantHtml",
        messageId,
        html,
      });
    };

    try {
      const result = await runChatTurn({
        baseUrl: this.deps.getClient().baseUrl,
        model: resolved.model,
        messages: this.history,
        workspaceRoot: ws?.root ?? null,
        allowEdits,
        think,
        numCtx: this.deps.getDefaultContext(),
        maxToolRounds: 8,
        activeFile,
        signal: abort.signal,
        writer: this.createVscodeWriter(),
        onRoundStart: (round) => {
          if (round > 1 && streamedText.length > 0 && !streamedText.endsWith("\n\n")) {
            streamedText += "\n\n";
          }
        },
        onToken: (token) => {
          streamedText += token;
          flushRender(false);
        },
        onToolCall: (event: ToolCallEvent) => {
          void this.panel.webview.postMessage({
            type: "toolCall",
            messageId,
            event,
          });
        },
      });

      this.history = result.messages;
      if (!streamedText && result.assistantText) {
        streamedText = result.assistantText;
      }
      flushRender(true);

      void this.panel.webview.postMessage({
        type: "turnDone",
        messageId,
        aborted: result.aborted,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      void this.panel.webview.postMessage({
        type: "turnError",
        messageId,
        message: msg,
      });
    } finally {
      if (this.currentAbort === abort) {
        this.currentAbort = null;
      }
      this.isBusy = false;
      await this.syncHeaderState();
    }
  }

  public static buildHtml(webview: vscode.Webview): string {
    const nonce = crypto.randomBytes(16).toString("base64");
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}';" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Abliterated Chat</title>
  <style>
    *, *::before, *::after {
      box-sizing: border-box;
    }
    html, body {
      margin: 0;
      padding: 0;
      height: 100%;
      width: 100%;
      overflow-x: hidden;
      font-family: var(--vscode-font-family);
      font-size: var(--vscode-font-size, 13px);
      color: var(--vscode-editor-foreground);
      background: var(--vscode-editor-background);
    }
    .app {
      display: flex;
      flex-direction: column;
      height: 100vh;
      width: 100%;
      min-width: 0;
      overflow-x: hidden;
    }
    .topbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 10px 14px;
      border-bottom: 1px solid var(--vscode-panel-border, rgba(128,128,128,0.2));
      min-width: 0;
    }
    .topbar-meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      min-width: 0;
      flex: 1 1 auto;
    }
    .model-badge {
      background: transparent;
      border: 1px solid var(--vscode-panel-border, rgba(128,128,128,0.35));
      color: var(--vscode-editor-foreground);
      border-radius: 4px;
      padding: 3px 8px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      max-width: 100%;
      overflow-wrap: anywhere;
      text-align: left;
    }
    .model-badge:hover {
      background: var(--vscode-list-hoverBackground, rgba(128,128,128,0.12));
    }
    .workspace-label {
      font-size: 12px;
      color: var(--vscode-descriptionForeground);
      overflow-wrap: anywhere;
      min-width: 0;
    }
    .ghost-btn {
      background: transparent;
      border: 1px solid var(--vscode-panel-border, rgba(128,128,128,0.35));
      color: var(--vscode-editor-foreground);
      border-radius: 4px;
      padding: 4px 10px;
      font-size: 12px;
      cursor: pointer;
    }
    .ghost-btn:hover {
      background: var(--vscode-list-hoverBackground, rgba(128,128,128,0.12));
    }
    button:focus-visible, textarea:focus-visible, input:focus-visible, summary:focus-visible {
      outline: 2px solid var(--vscode-focusBorder);
      outline-offset: 1px;
    }
    .status-banner {
      display: none;
      margin: 10px 14px 0;
      padding: 8px 10px;
      border-radius: 4px;
      font-size: 12px;
      border: 1px solid var(--vscode-inputValidation-warningBorder, var(--vscode-contrastBorder, rgba(200,150,0,0.4)));
      background: var(--vscode-inputValidation-warningBackground, rgba(200,150,0,0.12));
      overflow-wrap: anywhere;
    }
    .messages {
      flex: 1 1 auto;
      overflow-y: auto;
      overflow-x: hidden;
      padding: 14px;
      display: flex;
      flex-direction: column;
      gap: 14px;
      min-width: 0;
    }
    .empty-state {
      margin: auto 0;
      padding: 16px 8px;
      text-align: left;
      color: var(--vscode-descriptionForeground);
      min-width: 0;
    }
    .empty-title {
      font-size: 15px;
      font-weight: 600;
      color: var(--vscode-editor-foreground);
      margin-bottom: 6px;
    }
    .empty-sub {
      font-size: 12px;
      line-height: 1.5;
      margin-bottom: 12px;
    }
    .starter-row {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      min-width: 0;
    }
    .starter-chip {
      background: var(--vscode-sideBar-background, rgba(128,128,128,0.08));
      border: 1px solid var(--vscode-panel-border, rgba(128,128,128,0.3));
      color: var(--vscode-editor-foreground);
      border-radius: 4px;
      padding: 6px 10px;
      font-size: 12px;
      cursor: pointer;
      text-align: left;
      overflow-wrap: anywhere;
    }
    .starter-chip:hover {
      background: var(--vscode-list-hoverBackground, rgba(128,128,128,0.16));
    }
    .turn {
      display: flex;
      flex-direction: column;
      gap: 8px;
      min-width: 0;
    }
    .bubble {
      padding: 10px 12px;
      border-radius: 6px;
      line-height: 1.5;
      min-width: 0;
      max-width: 100%;
      overflow-wrap: anywhere;
      word-break: break-word;
    }
    .bubble-user {
      background: var(--vscode-input-background);
      border: 1px solid var(--vscode-input-border, var(--vscode-panel-border, rgba(128,128,128,0.25)));
      white-space: pre-wrap;
    }
    .bubble-assistant {
      background: transparent;
      padding: 4px 2px;
    }
    .bubble-label {
      font-size: 11px;
      font-weight: 600;
      color: var(--vscode-descriptionForeground);
      margin-bottom: 4px;
      text-transform: uppercase;
      letter-spacing: 0.03em;
    }
    .bubble-assistant p {
      margin: 0 0 8px 0;
    }
    .bubble-assistant p:last-child {
      margin-bottom: 0;
    }
    .bubble-assistant ul, .bubble-assistant ol {
      margin: 4px 0 8px 0;
      padding-left: 20px;
    }
    .bubble-assistant li {
      margin-bottom: 4px;
    }
    .bubble-assistant h3, .bubble-assistant h4 {
      margin: 10px 0 6px 0;
      font-size: 13px;
    }
    .inline-code {
      font-family: var(--vscode-editor-font-family, monospace);
      font-size: 0.92em;
      background: var(--vscode-textCodeBlock-background, rgba(128,128,128,0.16));
      padding: 1px 4px;
      border-radius: 3px;
      overflow-wrap: anywhere;
    }
    .code-block {
      margin: 8px 0;
      border: 1px solid var(--vscode-panel-border, rgba(128,128,128,0.3));
      border-radius: 5px;
      background: var(--vscode-textCodeBlock-background, rgba(128,128,128,0.12));
      max-width: 100%;
      min-width: 0;
      overflow: hidden;
    }
    .code-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 4px 8px;
      border-bottom: 1px solid var(--vscode-panel-border, rgba(128,128,128,0.2));
      font-size: 11px;
      color: var(--vscode-descriptionForeground);
    }
    .copy-code-btn {
      background: transparent;
      border: 1px solid var(--vscode-panel-border, rgba(128,128,128,0.35));
      color: var(--vscode-editor-foreground);
      border-radius: 3px;
      padding: 2px 7px;
      font-size: 11px;
      cursor: pointer;
    }
    .copy-code-btn:hover {
      background: var(--vscode-list-hoverBackground, rgba(128,128,128,0.18));
    }
    .code-block pre {
      margin: 0;
      padding: 10px;
      overflow-x: auto;
      max-width: 100%;
      font-family: var(--vscode-editor-font-family, monospace);
      font-size: 12px;
      line-height: 1.45;
    }
    .tool-list {
      display: flex;
      flex-direction: column;
      gap: 6px;
      min-width: 0;
    }
    .tool-pill {
      border: 1px solid var(--vscode-panel-border, rgba(128,128,128,0.28));
      border-radius: 5px;
      background: var(--vscode-sideBar-background, rgba(128,128,128,0.06));
      padding: 5px 8px;
      font-size: 12px;
      min-width: 0;
      max-width: 100%;
    }
    .tool-pill summary {
      cursor: pointer;
      color: var(--vscode-descriptionForeground);
      overflow-wrap: anywhere;
      list-style: none;
    }
    .tool-pill summary::-webkit-details-marker {
      display: none;
    }
    .tool-pill[data-status="error"] summary {
      color: var(--vscode-errorForeground, #f48771);
    }
    .tool-output {
      margin: 6px 0 2px;
      padding: 8px;
      border-radius: 4px;
      background: var(--vscode-textCodeBlock-background, rgba(128,128,128,0.12));
      font-family: var(--vscode-editor-font-family, monospace);
      font-size: 11px;
      line-height: 1.4;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      max-height: 220px;
      overflow-y: auto;
    }
    .error-note {
      color: var(--vscode-errorForeground, #f48771);
      font-size: 12px;
      padding: 6px 8px;
      border: 1px solid var(--vscode-inputValidation-errorBorder, rgba(244,135,113,0.45));
      border-radius: 4px;
      overflow-wrap: anywhere;
    }
    .composer {
      border-top: 1px solid var(--vscode-panel-border, rgba(128,128,128,0.25));
      padding: 10px 14px 12px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      min-width: 0;
    }
    .composer-box {
      display: flex;
      gap: 8px;
      align-items: flex-end;
      min-width: 0;
    }
    .prompt-input {
      flex: 1 1 auto;
      min-width: 0;
      resize: none;
      min-height: 38px;
      max-height: 160px;
      padding: 8px 10px;
      border-radius: 5px;
      border: 1px solid var(--vscode-input-border, var(--vscode-panel-border, rgba(128,128,128,0.35)));
      background: var(--vscode-input-background);
      color: var(--vscode-input-foreground);
      font-family: var(--vscode-font-family);
      font-size: var(--vscode-font-size, 13px);
      line-height: 1.4;
      overflow-y: auto;
    }
    .send-btn {
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
      border: 1px solid var(--vscode-contrastBorder, transparent);
      border-radius: 5px;
      padding: 8px 14px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      flex-shrink: 0;
    }
    .send-btn:hover {
      background: var(--vscode-button-hoverBackground);
    }
    .topbar-actions {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }
  </style>
</head>
<body>
  <div class="app" role="main" aria-label="Abliterated Codebase Chat">
    <header class="topbar">
      <div class="topbar-meta">
        <button class="model-badge" id="modelBadge" type="button" title="Switch active local model">Loading model...</button>
        <span class="workspace-label" id="workspaceLabel"></span>
      </div>
      <div class="topbar-actions">
        <button class="ghost-btn" id="newChatBtn" type="button">New Chat</button>
        <button class="ghost-btn" id="settingsBtn" type="button" title="Chat settings">Settings</button>
      </div>
    </header>

    <div class="status-banner" id="statusBanner" role="alert"></div>

    <section class="messages" id="messages" aria-live="polite">
      <div class="empty-state" id="emptyState">
        <div class="empty-title">Local Codebase Chat</div>
        <div class="empty-sub">Runs 100% locally through Ollama with no GitHub or Copilot sign-in. The model can list, search, read, and edit files in your open folder.</div>
        <div class="starter-row">
          <button class="starter-chip" type="button" data-prompt="Summarize this codebase structure and main entry points.">Summarize this codebase</button>
          <button class="starter-chip" type="button" data-prompt="Explain what the currently open file does and point out any bugs or edge cases.">Review active file</button>
          <button class="starter-chip" type="button" data-prompt="Search the codebase for TODO or FIXME comments and list them.">Find TODOs</button>
        </div>
      </div>
    </section>

    <footer class="composer">
      <div class="composer-box">
        <textarea
          class="prompt-input"
          id="promptInput"
          rows="1"
          placeholder="Ask about your codebase or request an edit..."
          aria-label="Chat message"
        ></textarea>
        <button class="send-btn" id="sendBtn" type="button">Send</button>
      </div>
    </footer>
  </div>

  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();
    const messagesEl = document.getElementById("messages");
    const emptyStateEl = document.getElementById("emptyState");
    const modelBadgeEl = document.getElementById("modelBadge");
    const workspaceLabelEl = document.getElementById("workspaceLabel");
    const statusBannerEl = document.getElementById("statusBanner");
    const promptInputEl = document.getElementById("promptInput");
    const sendBtnEl = document.getElementById("sendBtn");
    const newChatBtnEl = document.getElementById("newChatBtn");
    const settingsBtnEl = document.getElementById("settingsBtn");

    let isBusy = false;
    const turnNodes = new Map();

    function scrollToBottom() {
      messagesEl.scrollTop = messagesEl.scrollHeight;
    }

    function autoGrow() {
      promptInputEl.style.height = "auto";
      promptInputEl.style.height = Math.min(160, Math.max(38, promptInputEl.scrollHeight)) + "px";
    }

    function setBusy(busy) {
      isBusy = busy;
      sendBtnEl.textContent = busy ? "Stop" : "Send";
      promptInputEl.disabled = busy;
    }

    function sendPrompt(overrideText) {
      if (isBusy) {
        vscode.postMessage({ type: "stop" });
        return;
      }
      const text = (typeof overrideText === "string" ? overrideText : promptInputEl.value).trim();
      if (!text) return;
      promptInputEl.value = "";
      autoGrow();
      vscode.postMessage({
        type: "send",
        text,
      });
    }

    sendBtnEl.addEventListener("click", () => sendPrompt());
    newChatBtnEl.addEventListener("click", () => vscode.postMessage({ type: "newChat" }));
    settingsBtnEl.addEventListener("click", () => vscode.postMessage({ type: "openSettings" }));
    modelBadgeEl.addEventListener("click", () => vscode.postMessage({ type: "switchModel" }));

    promptInputEl.addEventListener("input", autoGrow);
    promptInputEl.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendPrompt();
      }
    });

    messagesEl.addEventListener("click", (e) => {
      const target = e.target;
      if (!(target instanceof HTMLElement)) return;

      const chip = target.closest(".starter-chip");
      if (chip instanceof HTMLElement && chip.dataset.prompt) {
        sendPrompt(chip.dataset.prompt);
        return;
      }

      const copyBtn = target.closest(".copy-code-btn");
      if (copyBtn instanceof HTMLElement) {
        const block = copyBtn.closest(".code-block");
        const codeEl = block ? block.querySelector("code") : null;
        if (codeEl) {
          vscode.postMessage({ type: "copyCode", text: codeEl.textContent || "" });
          const prev = copyBtn.textContent;
          copyBtn.textContent = "Copied";
          setTimeout(() => {
            copyBtn.textContent = prev || "Copy";
          }, 1200);
        }
      }
    });

    function createTurnNode(messageId, userText) {
      if (emptyStateEl) emptyStateEl.style.display = "none";
      const turn = document.createElement("div");
      turn.className = "turn";

      const userBubble = document.createElement("div");
      userBubble.className = "bubble bubble-user";
      userBubble.textContent = userText;
      turn.appendChild(userBubble);

      const toolList = document.createElement("div");
      toolList.className = "tool-list";
      turn.appendChild(toolList);

      const assistantWrap = document.createElement("div");
      assistantWrap.className = "bubble bubble-assistant";
      const body = document.createElement("div");
      body.className = "assistant-body";
      body.textContent = "Working...";
      assistantWrap.appendChild(body);
      turn.appendChild(assistantWrap);

      messagesEl.appendChild(turn);
      const record = { turn, toolList, body, tools: new Map() };
      turnNodes.set(messageId, record);
      scrollToBottom();
      return record;
    }

    function upsertToolPill(record, event) {
      let pill = record.tools.get(event.id);
      if (!pill) {
        pill = document.createElement("details");
        pill.className = "tool-pill";
        const summary = document.createElement("summary");
        const pre = document.createElement("pre");
        pre.className = "tool-output";
        pill.appendChild(summary);
        pill.appendChild(pre);
        record.toolList.appendChild(pill);
        record.tools.set(event.id, pill);
      }
      pill.dataset.status = event.status;
      const summary = pill.querySelector("summary");
      const pre = pill.querySelector("pre");
      const prefix = event.status === "running" ? "[...] " : event.status === "error" ? "[!] " : "[ok] ";
      if (summary) summary.textContent = prefix + event.summary;
      if (pre) pre.textContent = event.output || "";
      scrollToBottom();
    }

    window.addEventListener("message", (event) => {
      const msg = event.data;
      if (!msg || typeof msg.type !== "string") return;

      if (msg.type === "header") {
        modelBadgeEl.textContent = msg.model || "No model selected";
        workspaceLabelEl.textContent = msg.workspaceName || "";
        if (msg.note) {
          statusBannerEl.textContent = msg.note;
          statusBannerEl.style.display = "block";
        } else {
          statusBannerEl.style.display = "none";
        }
        setBusy(Boolean(msg.busy));
      } else if (msg.type === "cleared") {
        turnNodes.clear();
        while (messagesEl.firstChild) {
          messagesEl.removeChild(messagesEl.firstChild);
        }
        if (emptyStateEl) {
          emptyStateEl.style.display = "block";
          messagesEl.appendChild(emptyStateEl);
        }
        setBusy(false);
      } else if (msg.type === "turnStart") {
        setBusy(true);
        createTurnNode(msg.messageId, msg.userText);
      } else if (msg.type === "toolCall") {
        const record = turnNodes.get(msg.messageId);
        if (record) upsertToolPill(record, msg.event);
      } else if (msg.type === "assistantHtml") {
        const record = turnNodes.get(msg.messageId);
        if (record) {
          record.body.innerHTML = msg.html || "";
          scrollToBottom();
        }
      } else if (msg.type === "turnDone") {
        const record = turnNodes.get(msg.messageId);
        if (record && !record.body.innerHTML.trim()) {
          record.body.textContent = msg.aborted ? "Stopped." : "Done.";
        }
        setBusy(false);
        promptInputEl.focus();
      } else if (msg.type === "turnError") {
        const record = turnNodes.get(msg.messageId);
        if (record) {
          const errDiv = document.createElement("div");
          errDiv.className = "error-note";
          errDiv.textContent = msg.message || "Chat request failed.";
          record.turn.appendChild(errDiv);
        }
        setBusy(false);
        promptInputEl.focus();
      } else if (msg.type === "error") {
        statusBannerEl.textContent = msg.message || "Error";
        statusBannerEl.style.display = "block";
        setBusy(false);
      }
    });

    vscode.postMessage({ type: "ready" });
  </script>
</body>
</html>`;
  }
}
