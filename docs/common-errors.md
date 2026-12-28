# Common Local Coding Errors

This page lists the exact errors people hit when setting up local or abliterated models in VS Code with Ollama, and what this extension does about each one.

## `System message must be at the beginning.`

- **Where it comes from:** Many Qwen3.5 GGUF chat templates include `raise_exception('System message must be at the beginning.')`. VS Code agent mode and multi-turn tools often insert a second system message mid-conversation, causing Ollama to return HTTP 500.
- **What this extension fixes:** Setup Diagnostics and `src/core/template-fix.ts` detect this guard in `/api/show` and generate a patched Jinja template. When Ollama accepts template overrides, `createContextModel` applies the patch automatically.
- **What is not fixed automatically (verified live on Ollama 0.40.25):** When a GGUF uses `template_source: gguf_chat_template` on Ollama's `llamacpp` runner, Ollama's `/api/create` endpoint parses `template` as a Go template and rejects Jinja overrides with HTTP 400. In that case this extension creates the 32K context copy cleanly without crashing, flags the model in Diagnostics, and warns you to keep system messages at the start or use a chat client that merges mid-chat system messages.

## `does not support tools`

- **Where it comes from:** Ollama checks whether a model's template and metadata advertise the `tools` capability. Without it, VS Code Chat will not let the model edit files or run tools.
- **What this extension fixes:** Setup Diagnostics and the post-install Check inspect `/api/show` capabilities before you open Chat and warn you if `tools` is missing.
- **What is not fixed automatically:** If a third-party GGUF was packaged without a tool-capable chat template, this extension marks it `Chat only` rather than guessing a new template from scratch.

## `exceeds the available context size (4096 tokens)`

- **Where it comes from:** Ollama defaults to a 4,096 token context window on many machines. VS Code coding prompts with file context and tool schemas routinely use 15K to 30K tokens, so long prompts get truncated or fail.
- **What this extension fixes:** 1-click setup creates a dedicated local copy with `num_ctx: 32768` (or automatically steps down to `16384` or `8192` in Auto mode when memory is tight).

## `500 Internal Server Error: unable to load model`

- **Where it comes from:** Loading a 9B model at 32K context takes more memory than the file size on disk (for example, 7.14 GB in RAM for a 5.63 GB Q4_K_M file). Running out of RAM or VRAM triggers HTTP 500.
- **What this extension fixes:** Hardware fit checks compare your usable memory against measured 32K memory plus a 0.5 GB safety margin before you download. The Diagnostics drawer also shows live `/api/ps` memory usage with a one-click Unload button.

## `MODEL_NO_TOOLS_USED`

- **Where it comes from:** Some models advertise `tools` in Ollama metadata but still answer in plain text instead of calling a tool when asked to read or edit a file.
- **What this extension fixes:** The post-install Check sends a real coding tool call (`read_file`) to the local model and verifies that the model returns a valid tool call with arguments before you start coding.
