import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as http from "node:http";
import * as os from "node:os";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import { buildCodingSystemPrompt, runChatTurn } from "../src/core/chat-engine";
import { renderSafeMarkdown } from "../src/core/chat-markdown";
import {
  executeWorkspaceTool,
  getWorkspaceToolDefinitions,
  resolveSafeWorkspacePath,
} from "../src/core/workspace-tools";

const repoRoot = path.resolve(__dirname, "..", "..");

describe("workspace codebase tools and path-traversal protection", () => {
  let tmpRoot = "";
  let outsideFile = "";

  before(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "ablit-chat-test-"));
    outsideFile = path.join(path.dirname(tmpRoot), `outside-${Date.now()}.txt`);
    fs.writeFileSync(outsideFile, "TOP_SECRET_OUTSIDE", "utf8");

    fs.mkdirSync(path.join(tmpRoot, "src"), { recursive: true });
    fs.mkdirSync(path.join(tmpRoot, "node_modules", "pkg"), { recursive: true });
    fs.mkdirSync(path.join(tmpRoot, ".git"), { recursive: true });

    fs.writeFileSync(
      path.join(tmpRoot, "src", "index.ts"),
      [
        'export const APP_NAME = "demo-app";',
        "export function greet(name: string): string {",
        '  return "Hello " + name;',
        "}",
        "",
      ].join("\n"),
      "utf8"
    );
    fs.writeFileSync(
      path.join(tmpRoot, "node_modules", "pkg", "ignored.js"),
      'const secret = "APP_NAME_IGNORED";\n',
      "utf8"
    );
    fs.writeFileSync(path.join(tmpRoot, ".git", "HEAD"), "ref: refs/heads/main\n", "utf8");
  });

  after(() => {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
    if (fs.existsSync(outsideFile)) {
      fs.unlinkSync(outsideFile);
    }
  });

  it("lists files while skipping .git and node_modules", async () => {
    const res = await executeWorkspaceTool(tmpRoot, "list_files", {}, { allowEdits: true });
    assert.equal(res.ok, true);
    assert.ok(res.output.includes("src/index.ts"));
    assert.equal(res.output.includes("node_modules"), false);
    assert.equal(res.output.includes(".git"), false);
  });

  it("searches files and returns file:line snippets while skipping node_modules", async () => {
    const res = await executeWorkspaceTool(
      tmpRoot,
      "search_files",
      { query: "APP_NAME" },
      { allowEdits: true }
    );
    assert.equal(res.ok, true);
    assert.ok(res.output.includes("src/index.ts:1:"));
    assert.equal(res.output.includes("ignored.js"), false);
  });

  it("reads files with 1-based line numbers and supports line ranges", async () => {
    const res = await executeWorkspaceTool(
      tmpRoot,
      "read_file",
      { path: "src/index.ts", startLine: 2, endLine: 3 },
      { allowEdits: true }
    );
    assert.equal(res.ok, true);
    assert.ok(res.output.includes("2: export function greet"));
    assert.ok(res.output.includes('3:   return "Hello " + name;'));
    assert.equal(res.output.includes("1: export const APP_NAME"), false);
  });

  it("edits a unique snippet and writes a new file when allowEdits is true", async () => {
    const editRes = await executeWorkspaceTool(
      tmpRoot,
      "edit_file",
      {
        path: "src/index.ts",
        oldText: '  return "Hello " + name;',
        newText: '  return "Hi " + name + "!";',
      },
      { allowEdits: true }
    );
    assert.equal(editRes.ok, true);
    assert.equal(editRes.touchedFile, "src/index.ts");
    const updated = fs.readFileSync(path.join(tmpRoot, "src", "index.ts"), "utf8");
    assert.ok(updated.includes('return "Hi " + name + "!";'));

    const writeRes = await executeWorkspaceTool(
      tmpRoot,
      "write_file",
      { path: "src/utils/math.ts", content: "export const add = (a: number, b: number) => a + b;\n" },
      { allowEdits: true }
    );
    assert.equal(writeRes.ok, true);
    assert.equal(writeRes.touchedFile, "src/utils/math.ts");
    assert.ok(fs.existsSync(path.join(tmpRoot, "src", "utils", "math.ts")));
  });

  it("blocks edit_file and write_file when allowEdits is false", async () => {
    assert.equal(getWorkspaceToolDefinitions({ allowEdits: false }).length, 3);
    assert.equal(getWorkspaceToolDefinitions({ allowEdits: true }).length, 5);

    const editRes = await executeWorkspaceTool(
      tmpRoot,
      "edit_file",
      { path: "src/index.ts", oldText: "demo-app", newText: "hacked" },
      { allowEdits: false }
    );
    assert.equal(editRes.ok, false);
    assert.ok(editRes.output.toLowerCase().includes("disabled"));

    const writeRes = await executeWorkspaceTool(
      tmpRoot,
      "write_file",
      { path: "src/blocked.ts", content: "nope" },
      { allowEdits: false }
    );
    assert.equal(writeRes.ok, false);
    assert.equal(fs.existsSync(path.join(tmpRoot, "src", "blocked.ts")), false);
  });

  it("strictly rejects path traversal outside the workspace root", async () => {
    assert.throws(() => resolveSafeWorkspacePath(tmpRoot, "../outside.txt"), /escapes workspace root/i);
    assert.throws(() => resolveSafeWorkspacePath(tmpRoot, outsideFile), /escapes workspace root/i);

    const readTraversal = await executeWorkspaceTool(
      tmpRoot,
      "read_file",
      { path: "../" + path.basename(outsideFile) },
      { allowEdits: true }
    );
    assert.equal(readTraversal.ok, false);
    assert.ok(readTraversal.output.includes("escapes workspace root"));

    const writeTraversal = await executeWorkspaceTool(
      tmpRoot,
      "write_file",
      { path: "../escaped.txt", content: "bad" },
      { allowEdits: true }
    );
    assert.equal(writeTraversal.ok, false);
    assert.ok(writeTraversal.output.includes("escapes workspace root"));
  });
});

describe("streaming NDJSON /api/chat and multi-turn tool-call loop", () => {
  let tmpRoot = "";
  let server: http.Server;
  let baseUrl = "";
  const seenRequests: Array<{ model: string; messages: Array<{ role: string; content: string }>; think?: boolean }> = [];

  before(async () => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "ablit-engine-test-"));
    fs.writeFileSync(
      path.join(tmpRoot, "package.json"),
      JSON.stringify({ name: "sample-codebase", version: "1.2.3" }, null, 2),
      "utf8"
    );

    server = http.createServer((req, res) => {
      if (req.method !== "POST" || req.url !== "/api/chat") {
        res.writeHead(404);
        res.end();
        return;
      }
      let raw = "";
      req.on("data", (chunk) => {
        raw += chunk.toString("utf8");
      });
      req.on("end", () => {
        const body = JSON.parse(raw) as {
          model: string;
          messages: Array<{ role: string; content: string }>;
          think?: boolean;
        };
        seenRequests.push(body);
        res.writeHead(200, { "Content-Type": "application/x-ndjson" });

        const hasToolResponse = body.messages.some((m) => m.role === "tool");
        if (!hasToolResponse) {
          res.write(
            JSON.stringify({
              model: body.model,
              message: {
                role: "assistant",
                content: "",
                tool_calls: [
                  {
                    function: {
                      name: "read_file",
                      arguments: { path: "package.json" },
                    },
                  },
                ],
              },
              done: true,
            }) + "\n"
          );
          res.end();
          return;
        }

        const chunks = [
          "The project ",
          "is **sample-codebase** ",
          "at version `1.2.3`.",
        ];
        for (const token of chunks) {
          res.write(
            JSON.stringify({
              model: body.model,
              message: { role: "assistant", content: token },
              done: false,
            }) + "\n"
          );
        }
        res.write(
          JSON.stringify({
            model: body.model,
            message: { role: "assistant", content: "" },
            done: true,
          }) + "\n"
        );
        res.end();
      });
    });

    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => {
        const addr = server.address();
        if (addr && typeof addr === "object") {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it("executes read_file tool call and streams final answer across 2 rounds", async () => {
    const tokens: string[] = [];
    const toolEvents: string[] = [];

    const result = await runChatTurn({
      baseUrl,
      model: "abliterated-test:latest",
      messages: [{ role: "user", content: "What is the package name and version?" }],
      workspaceRoot: tmpRoot,
      allowEdits: true,
      think: false,
      numCtx: 32768,
      activeFile: { relPath: "package.json", languageId: "json" },
      onToken: (t) => tokens.push(t),
      onToolCall: (ev) => toolEvents.push(`${ev.status}:${ev.name}`),
    });

    assert.equal(result.aborted, false);
    assert.equal(result.rounds, 2);
    assert.equal(tokens.join(""), "The project is **sample-codebase** at version `1.2.3`.");
    assert.equal(result.assistantText, "The project is **sample-codebase** at version `1.2.3`.");
    assert.deepEqual(toolEvents, ["running:read_file", "done:read_file"]);
    assert.equal(seenRequests.length, 2);
    assert.equal(seenRequests[0].think, false);
    const toolMsg = seenRequests[1].messages.find((m) => m.role === "tool");
    assert.ok(toolMsg && toolMsg.content.includes('"sample-codebase"'));
  });

  it("builds a coding system prompt with active file context", () => {
    const prompt = buildCodingSystemPrompt(tmpRoot, false, {
      relPath: "src/app.ts",
      languageId: "typescript",
      selection: "const x = 1;",
      selectionRange: "lines 1-1",
    });
    assert.ok(prompt.includes("read-only workspace tools"));
    assert.ok(prompt.includes("Active editor file: src/app.ts (typescript)"));
    assert.ok(prompt.includes("const x = 1;"));
  });
});

describe("XSS-safe chat markdown and chat-panel CSS hygiene", () => {
  it("escapes script/html payloads and renders fenced code blocks with Copy button and no inline onclick", () => {
    const md = [
      'Hello <script>alert(1)</script> and <img src=x onerror="evil()">',
      "",
      "- **Bold** item with `inline_code`",
      "",
      "```ts",
      "const x = a < b && c > d;",
      "```",
    ].join("\n");

    const html = renderSafeMarkdown(md);
    assert.equal(html.includes("<script>"), false);
    assert.equal(html.includes("<img "), false);
    assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
    assert.ok(html.includes("<strong>Bold</strong>"));
    assert.ok(html.includes('<code class="inline-code">inline_code</code>'));
    assert.ok(html.includes('class="copy-code-btn"'));
    assert.ok(html.includes("const x = a &lt; b &amp;&amp; c &gt; d;"));
    assert.equal(/\sonclick\s*=/.test(html), false);
  });

  it("enforces zero horizontal scroll, strict CSP, and no em dashes or emojis in src/chat-panel.ts", () => {
    const chatPanelSrc = fs.readFileSync(path.join(repoRoot, "src", "chat-panel.ts"), "utf8");
    assert.ok(chatPanelSrc.includes("overflow-x: hidden"));
    assert.ok(chatPanelSrc.includes("box-sizing: border-box"));
    assert.ok(chatPanelSrc.includes("min-width: 0"));
    assert.ok(chatPanelSrc.includes("overflow-wrap: anywhere"));
    assert.ok(chatPanelSrc.includes("Content-Security-Policy"));
    assert.equal(chatPanelSrc.includes("white-space: nowrap"), false);
    assert.equal(/\sonclick\s*=/.test(chatPanelSrc), false);
    assert.equal(chatPanelSrc.includes("\u2014"), false, "No em dashes allowed in UI");
    assert.equal(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(chatPanelSrc), false, "No emojis allowed in UI");
  });

  it("renders many inline code spans quickly and never throws on pathological markdown", () => {
    const dense = ("Use `code` and **bold** text. ").repeat(4000);
    const started = Date.now();
    const html = renderSafeMarkdown(dense);
    const elapsed = Date.now() - started;
    assert.ok(html.includes('<code class="inline-code">code</code>'));
    assert.ok(elapsed < 1000, `Expected dense markdown to render in under 1s, took ${elapsed}ms`);

    const weirdInputs = [
      "###",
      "```bash\nunclosed fence",
      "`".repeat(5000),
      "\n".repeat(5000),
      "\u0000CODE0\u0000 and `tick`",
    ];
    for (const input of weirdInputs) {
      assert.doesNotThrow(() => renderSafeMarkdown(input));
    }
  });

  it("keeps all new src/core chat modules free of vscode imports", () => {
    for (const file of ["workspace-tools.ts", "chat-engine.ts", "chat-markdown.ts"]) {
      const content = fs.readFileSync(path.join(repoRoot, "src", "core", file), "utf8");
      assert.equal(/from\s+["']vscode["']/.test(content), false, `${file} must not import vscode`);
    }
  });
});
