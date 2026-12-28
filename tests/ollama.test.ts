import * as assert from "node:assert/strict";
import * as http from "node:http";
import { AddressInfo } from "node:net";
import { afterEach, describe, it } from "node:test";
import { runPostInstallCheck } from "../src/check";
import { runSetupDiagnostics } from "../src/diagnostics";
import { OllamaClient, OllamaError, PullProgress } from "../src/ollama";

type RouteHandler = (req: http.IncomingMessage, body: string, res: http.ServerResponse) => void;

async function startFakeOllama(handler: RouteHandler): Promise<{
  url: string;
  close: () => Promise<void>;
}> {
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk.toString("utf8");
    });
    req.on("end", () => {
      handler(req, body, res);
    });
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const { port } = server.address() as AddressInfo;

  return {
    url: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

let activeServer: { url: string; close: () => Promise<void> } | null = null;

afterEach(async () => {
  if (activeServer) {
    await activeServer.close();
    activeServer = null;
  }
});

describe("OllamaClient, diagnostics, and post-install check with fake HTTP server", () => {
  it("reports UNREACHABLE when Ollama is not running", async () => {
    const tmp = await startFakeOllama((_req, _body, res) => res.end());
    const deadUrl = tmp.url;
    await tmp.close();

    const client = new OllamaClient(deadUrl);
    await assert.rejects(
      () => client.getVersion(),
      (err: unknown) => err instanceof OllamaError && err.code === "UNREACHABLE"
    );
  });

  it("reports HTTP_ERROR when server returns 503", async () => {
    activeServer = await startFakeOllama((_req, _body, res) => {
      res.writeHead(503, { "Content-Type": "text/plain" });
      res.end("service unavailable");
    });

    const client = new OllamaClient(activeServer.url);
    await assert.rejects(
      () => client.listTags(),
      (err: unknown) => err instanceof OllamaError && err.code === "HTTP_ERROR" && err.status === 503
    );
  });

  it("detects when a download stream stops halfway", async () => {
    activeServer = await startFakeOllama((req, _body, res) => {
      if (req.url === "/api/pull") {
        res.writeHead(200, { "Content-Type": "application/x-ndjson" });
        res.write(JSON.stringify({ status: "pulling manifest" }) + "\n");
        res.write(JSON.stringify({ status: "downloading", completed: 50, total: 100 }) + "\n");
        res.end();
      }
    });

    const client = new OllamaClient(activeServer.url);
    await assert.rejects(
      () => client.pullModel("test-model"),
      (err: unknown) => err instanceof OllamaError && err.code === "STREAM_INCOMPLETE"
    );
  });

  it("detects disk full errors during pull", async () => {
    activeServer = await startFakeOllama((req, _body, res) => {
      if (req.url === "/api/pull") {
        res.writeHead(200, { "Content-Type": "application/x-ndjson" });
        res.write(JSON.stringify({ error: "write /models/blob: no space left on device" }) + "\n");
        res.end();
      }
    });

    const client = new OllamaClient(activeServer.url);
    await assert.rejects(
      () => client.pullModel("test-model"),
      (err: unknown) => err instanceof OllamaError && err.code === "DISK_FULL"
    );
  });

  it("fails post-install check when model lacks tools capability", async () => {
    activeServer = await startFakeOllama((req, _body, res) => {
      if (req.url === "/api/show") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ capabilities: ["completion"] }));
      }
    });

    const client = new OllamaClient(activeServer.url);
    const result = await runPostInstallCheck(client, "chat-only-model");
    assert.equal(result.ok, false);
    assert.equal(result.hasToolsCapability, false);
  });

  it("fails post-install check when model answers without making a tool call", async () => {
    activeServer = await startFakeOllama((req, _body, res) => {
      if (req.url === "/api/show") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ capabilities: ["tools", "completion"] }));
        return;
      }
      if (req.url === "/api/chat") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            model: "no-tool-call-model",
            message: { role: "assistant", content: "Sure, here is src/index.ts." },
            done: true,
          })
        );
      }
    });

    const client = new OllamaClient(activeServer.url);
    const result = await runPostInstallCheck(client, "no-tool-call-model");
    assert.equal(result.ok, false);
    assert.equal(result.hasToolsCapability, true);
    assert.equal(result.madeValidToolCall, false);
  });

  it("completes pull, template-patched context copy creation, and passing tool-call + late-system check", async () => {
    const captured: { createdPayload?: Record<string, unknown> } = {};
    const progressEvents: PullProgress[] = [];

    const buggyTemplate =
      "{%- if not loop.first %}{{- raise_exception('System message must be at the beginning.') }}{%- endif %}";

    activeServer = await startFakeOllama((req, body, res) => {
      if (req.url === "/api/pull") {
        res.writeHead(200, { "Content-Type": "application/x-ndjson" });
        res.write(JSON.stringify({ status: "downloading", completed: 50, total: 100 }) + "\n");
        res.write(JSON.stringify({ status: "downloading", completed: 100, total: 100 }) + "\n");
        res.write(JSON.stringify({ status: "success" }) + "\n");
        res.end();
        return;
      }
      if (req.url === "/api/show") {
        const parsed = JSON.parse(body) as { model: string };
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            capabilities: ["tools", "thinking", "completion"],
            template: parsed.model === "base-model" ? buggyTemplate : "patched-template",
          })
        );
        return;
      }
      if (req.url === "/api/create") {
        captured.createdPayload = JSON.parse(body) as Record<string, unknown>;
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ status: "success" }));
        return;
      }
      if (req.url === "/api/chat") {
        const parsed = JSON.parse(body) as { tools?: unknown[] };
        res.writeHead(200, { "Content-Type": "application/json" });
        if (parsed.tools) {
          res.end(
            JSON.stringify({
              model: "abliterated-huihui-qwen3.5-9b-32k",
              message: {
                role: "assistant",
                content: "",
                tool_calls: [
                  { function: { name: "read_file", arguments: { path: "src/index.ts" } } },
                ],
              },
              done: true,
            })
          );
        } else {
          res.end(
            JSON.stringify({
              model: "abliterated-huihui-qwen3.5-9b-32k",
              message: { role: "assistant", content: "READY" },
              done: true,
            })
          );
        }
      }
    });

    const client = new OllamaClient(activeServer.url);
    await client.pullModel("base-model", (p) => progressEvents.push(p));
    assert.equal(progressEvents.length, 3);
    assert.equal(progressEvents[0].percent, 50);

    const created = await client.createContextModel(
      "base-model",
      "abliterated-huihui-qwen3.5-9b-32k",
      32768,
      { fixLateSystemMessage: true }
    );
    assert.equal(created.templatePatched, true);
    assert.equal(typeof captured.createdPayload?.template, "string");
    assert.equal((captured.createdPayload?.template as string).includes("raise_exception"), false);

    const check = await runPostInstallCheck(client, "abliterated-huihui-qwen3.5-9b-32k", {
      think: false,
      testLateSystemMessage: true,
    });
    assert.equal(check.ok, true);
    assert.equal(check.lateSystemMessageOk, true);
    assert.equal(check.toolCallName, "read_file");
  });

  it("lists /api/ps running models, unloads a model, and runs setup diagnostics", async () => {
    const unloadCaptured: { body?: Record<string, unknown> } = {};
    activeServer = await startFakeOllama((req, body, res) => {
      if (req.url === "/api/version") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ version: "0.40.25" }));
        return;
      }
      if (req.url === "/api/tags") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            models: [{ name: "qwen3.5:9b", model: "qwen3.5:9b", size: 5600000000, digest: "abc" }],
          })
        );
        return;
      }
      if (req.url === "/api/ps") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            models: [
              {
                name: "qwen3.5:9b",
                model: "qwen3.5:9b",
                size: 7140739643,
                size_vram: 5134897643,
                context_length: 32768,
              },
            ],
          })
        );
        return;
      }
      if (req.url === "/api/show") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            capabilities: ["tools", "completion"],
            template: "{{- raise_exception('System message must be at the beginning.') }}",
          })
        );
        return;
      }
      if (req.url === "/api/chat") {
        unloadCaptured.body = JSON.parse(body) as Record<string, unknown>;
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ done: true }));
      }
    });

    const client = new OllamaClient(activeServer.url);
    const diag = await runSetupDiagnostics(client, false);
    assert.equal(diag.ollamaRunning, true);
    assert.equal(diag.ollamaVersion, "0.40.25");
    assert.equal(diag.ollamaExtensionInstalled, false);
    assert.equal(diag.runningModels.length, 1);
    assert.equal(diag.modelAudits[0].hasLateSystemBug, true);
    assert.equal(diag.modelAudits[0].hasSmallDefaultContext, true);

    await client.unloadModel("qwen3.5:9b");
    assert.equal(unloadCaptured.body?.keep_alive, 0);
  });

  it("refuses to delete a model not installed by this extension, and deletes owned ones", async () => {
    const deleted: string[] = [];
    activeServer = await startFakeOllama((req, body, res) => {
      if (req.url === "/api/delete" && req.method === "DELETE") {
        const parsed = JSON.parse(body) as { model: string };
        deleted.push(parsed.model);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end("{}");
      }
    });

    const client = new OllamaClient(activeServer.url);
    const owned = new Set<string>(["abliterated-huihui-qwen3.5-9b-32k"]);

    await assert.rejects(
      () => client.deleteInstalledModel("user-existing-model:latest", owned),
      (err: unknown) => err instanceof OllamaError && err.code === "NOT_OWNED"
    );
    assert.deepEqual(deleted, []);

    await client.deleteInstalledModel("abliterated-huihui-qwen3.5-9b-32k", owned);
    assert.deepEqual(deleted, ["abliterated-huihui-qwen3.5-9b-32k"]);
  });

  it("warms up a model with keep_alive and flags outdated Ollama version in diagnostics", async () => {
    const warmCaptured: { body?: Record<string, unknown> } = {};
    activeServer = await startFakeOllama((req, body, res) => {
      if (req.url === "/api/version") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ version: "0.14.0" }));
        return;
      }
      if (req.url === "/api/tags" || req.url === "/api/ps") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ models: [] }));
        return;
      }
      if (req.url === "/api/chat") {
        warmCaptured.body = JSON.parse(body) as Record<string, unknown>;
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ done: true }));
      }
    });

    const client = new OllamaClient(activeServer.url);
    const diag = await runSetupDiagnostics(client, true);
    assert.equal(diag.ollamaVersionCheck?.meetsRecommended, false);

    await client.warmUpModel("abliterated-huihui-qwen3.5-9b-32k", "10m");
    assert.equal(warmCaptured.body?.keep_alive, "10m");
  });
});
