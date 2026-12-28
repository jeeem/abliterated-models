import { PullProgressTracker } from "./core/progress";
import { validateOllamaBaseUrl } from "./core/url-guard";
import { sanitizeOllamaTag } from "./core/tag-sanitize";
import { analyzeAndPatchTemplate } from "./core/template-fix";

export type OllamaErrorCode =
  | "UNREACHABLE"
  | "HTTP_ERROR"
  | "DISK_FULL"
  | "STREAM_INCOMPLETE"
  | "ABORTED"
  | "NOT_OWNED";

export class OllamaError extends Error {
  readonly code: OllamaErrorCode;
  readonly status?: number;

  constructor(code: OllamaErrorCode, message: string, status?: number) {
    super(message);
    this.name = "OllamaError";
    this.code = code;
    this.status = status;
  }
}

export interface OllamaTag {
  name: string;
  model: string;
  size: number;
  digest: string;
  modified_at?: string;
  details?: {
    family?: string;
    parameter_size?: string;
    quantization_level?: string;
    context_length?: number;
  };
}

export interface OllamaRunningModel {
  name: string;
  model: string;
  size: number;
  size_vram: number;
  context_length?: number;
  expires_at?: string;
}

export interface OllamaShowResponse {
  modelfile?: string;
  parameters?: string;
  template?: string;
  template_source?: string;
  capabilities?: string[];
  details?: Record<string, unknown>;
}

export interface PullProgress {
  status: string;
  completed?: number;
  total?: number;
  percent?: number;
  speedMBps?: number | null;
  etaSeconds?: number | null;
  label?: string;
}

export interface OllamaToolDefinition {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: {
      type: "object";
      properties: Record<string, { type: string; description: string }>;
      required: string[];
    };
  };
}

export interface OllamaToolCall {
  function: {
    name: string;
    arguments: Record<string, unknown> | string;
  };
}

export interface OllamaChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  tool_calls?: OllamaToolCall[];
}

export interface OllamaChatRequest {
  model: string;
  messages: OllamaChatMessage[];
  tools?: OllamaToolDefinition[];
  stream?: false;
  think?: boolean;
  keep_alive?: string | number;
  options?: {
    temperature?: number;
    num_ctx?: number;
    num_predict?: number;
  };
}

export interface OllamaChatResponse {
  model: string;
  message: OllamaChatMessage;
  done: boolean;
  done_reason?: string;
  eval_count?: number;
  prompt_eval_count?: number;
}

export interface CreateContextModelResult {
  alias: string;
  numCtx: number;
  templatePatched: boolean;
  lateSystemBugDetected: boolean;
  templateNote?: string;
}

function isDiskFullText(text: string): boolean {
  return /no space left|disk full|enospc|not enough space/i.test(text);
}

export class OllamaClient {
  readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(baseUrl: string = "http://127.0.0.1:11434", fetchImpl: typeof fetch = fetch) {
    const check = validateOllamaBaseUrl(baseUrl);
    if (!check.valid || !check.normalizedUrl) {
      throw new OllamaError("HTTP_ERROR", check.error ?? "Invalid Ollama base URL.");
    }
    this.baseUrl = check.normalizedUrl;
    this.fetchImpl = fetchImpl;
  }

  private async request(endpoint: string, init: RequestInit = {}): Promise<Response> {
    let response: Response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}${endpoint}`, init);
    } catch (err) {
      if (init.signal?.aborted || (err instanceof Error && err.name === "AbortError")) {
        throw new OllamaError("ABORTED", "Request was cancelled.");
      }
      const detail = err instanceof Error ? err.message : String(err);
      throw new OllamaError(
        "UNREACHABLE",
        `Could not reach Ollama at ${this.baseUrl}. Make sure Ollama is installed and running (${detail}).`
      );
    }

    if (!response.ok) {
      const bodyText = await response.text().catch(() => "");
      if (isDiskFullText(bodyText)) {
        throw new OllamaError("DISK_FULL", `Ollama ran out of disk space: ${bodyText}`, response.status);
      }
      throw new OllamaError(
        "HTTP_ERROR",
        `Ollama returned HTTP ${response.status}${bodyText ? `: ${bodyText}` : ""}`,
        response.status
      );
    }

    return response;
  }

  async getVersion(): Promise<string> {
    const res = await this.request("/api/version", { method: "GET" });
    const data = (await res.json()) as { version?: string };
    return data.version ?? "unknown";
  }

  async listTags(): Promise<OllamaTag[]> {
    const res = await this.request("/api/tags", { method: "GET" });
    const data = (await res.json()) as { models?: OllamaTag[] };
    return Array.isArray(data.models) ? data.models : [];
  }

  async listRunningModels(): Promise<OllamaRunningModel[]> {
    const res = await this.request("/api/ps", { method: "GET" });
    const data = (await res.json()) as { models?: OllamaRunningModel[] };
    return Array.isArray(data.models) ? data.models : [];
  }

  async warmUpModel(model: string, keepAlive: string = "10m"): Promise<void> {
    await this.request("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model, messages: [], keep_alive: keepAlive, stream: false }),
    });
  }

  async unloadModel(model: string): Promise<void> {
    await this.request("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model, messages: [], keep_alive: 0, stream: false }),
    });
  }

  async showModel(model: string): Promise<OllamaShowResponse> {
    const res = await this.request("/api/show", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model }),
    });
    return (await res.json()) as OllamaShowResponse;
  }

  async pullModel(
    model: string,
    onProgress?: (progress: PullProgress) => void,
    signal?: AbortSignal
  ): Promise<void> {
    const tagCheck = sanitizeOllamaTag(model);
    if (!tagCheck.valid) {
      throw new OllamaError("HTTP_ERROR", tagCheck.reason ?? "Invalid Ollama model tag.");
    }
    const res = await this.request("/api/pull", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model, stream: true }),
      signal,
    });

    if (!res.body) {
      throw new OllamaError("STREAM_INCOMPLETE", "Ollama returned an empty pull stream.");
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder("utf-8");
    const tracker = new PullProgressTracker();
    let buffer = "";
    let sawSuccess = false;

    const handleEvent = (event: {
      status?: string;
      completed?: number;
      total?: number;
      error?: string;
    }) => {
      if (event.error) {
        if (isDiskFullText(event.error)) {
          throw new OllamaError("DISK_FULL", `Download stopped: ${event.error}`);
        }
        throw new OllamaError("HTTP_ERROR", `Download failed: ${event.error}`);
      }
      const status = event.status ?? "working";
      if (status === "success") {
        sawSuccess = true;
      }
      const snap = tracker.update(status, event.completed, event.total);
      onProgress?.({
        status,
        completed: event.completed,
        total: event.total,
        percent: snap.percent ?? undefined,
        speedMBps: snap.speedMBps,
        etaSeconds: snap.etaSeconds,
        label: snap.label,
      });
    };

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let newlineIndex = buffer.indexOf("\n");
        while (newlineIndex !== -1) {
          const line = buffer.slice(0, newlineIndex).trim();
          buffer = buffer.slice(newlineIndex + 1);
          if (line.length > 0) {
            handleEvent(JSON.parse(line));
          }
          newlineIndex = buffer.indexOf("\n");
        }
      }

      const trailing = buffer.trim();
      if (trailing.length > 0) {
        handleEvent(JSON.parse(trailing));
      }
    } catch (err) {
      if (err instanceof OllamaError) throw err;
      if (signal?.aborted || (err instanceof Error && err.name === "AbortError")) {
        throw new OllamaError("ABORTED", "Model download was cancelled.");
      }
      const detail = err instanceof Error ? err.message : String(err);
      throw new OllamaError("STREAM_INCOMPLETE", `Download stopped early: ${detail}`);
    }

    if (!sawSuccess) {
      throw new OllamaError(
        "STREAM_INCOMPLETE",
        "Download stream ended before Ollama reported success."
      );
    }
  }

  async createContextModel(
    baseModel: string,
    targetAlias: string,
    numCtx: number,
    options: { fixLateSystemMessage?: boolean } = {}
  ): Promise<CreateContextModelResult> {
    let patchedTemplate: string | undefined;
    let templatePatched = false;
    let lateSystemBugDetected = false;
    let templateNote: string | undefined;

    if (options.fixLateSystemMessage) {
      try {
        const show = await this.showModel(baseModel);
        if (typeof show.template === "string" && show.template.length > 0) {
          const analysis = analyzeAndPatchTemplate(show.template);
          lateSystemBugDetected = analysis.hasLateSystemBug;
          if (analysis.patched) {
            if (show.template_source === "gguf_chat_template") {
              templateNote =
                "Detected late system message guard in embedded GGUF Jinja template (template_source=gguf_chat_template). Ollama /api/create only accepts Go templates and cannot override GGUF Jinja templates directly.";
            } else {
              patchedTemplate = analysis.patchedTemplate;
            }
          }
        }
      } catch {
        // Proceed with context setup even if /api/show is unavailable on an older server.
      }
    }

    const basePayload: Record<string, unknown> = {
      model: targetAlias,
      from: baseModel,
      parameters: { num_ctx: numCtx },
      stream: false,
    };

    if (patchedTemplate) {
      try {
        await this.request("/api/create", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...basePayload, template: patchedTemplate }),
        });
        templatePatched = true;
      } catch (err) {
        if (err instanceof OllamaError && err.status === 400) {
          templateNote =
            "Ollama rejected Jinja template override with HTTP 400; created context copy without template override.";
          await this.request("/api/create", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(basePayload),
          });
        } else {
          throw err;
        }
      }
    } else {
      await this.request("/api/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(basePayload),
      });
    }

    return { alias: targetAlias, numCtx, templatePatched, lateSystemBugDetected, templateNote };
  }

  async createContextCopy(
    baseModel: string,
    targetAlias: string,
    numCtx: number
  ): Promise<void> {
    await this.createContextModel(baseModel, targetAlias, numCtx, {
      fixLateSystemMessage: false,
    });
  }

  async deleteInstalledModel(model: string, installedByUs: ReadonlySet<string>): Promise<void> {
    const tagCheck = sanitizeOllamaTag(model);
    if (!tagCheck.valid) {
      throw new OllamaError("HTTP_ERROR", tagCheck.reason ?? "Invalid Ollama model tag.");
    }
    if (!installedByUs.has(model)) {
      throw new OllamaError(
        "NOT_OWNED",
        `Refusing to delete "${model}" because this extension did not install it.`
      );
    }
    await this.request("/api/delete", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model }),
    });
  }

  async chat(request: OllamaChatRequest, signal?: AbortSignal): Promise<OllamaChatResponse> {
    const res = await this.request("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...request, stream: false }),
      signal,
    });
    return (await res.json()) as OllamaChatResponse;
  }
}
