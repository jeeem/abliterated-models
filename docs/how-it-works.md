# How it works

Abliterated Models is a VS Code extension for local coding chat. The default path is one click.

## What 1-Click Install & Start does

1. Reads RAM, GPU, and free disk space from the computer.
2. Picks a catalog model that fits that machine at a coding context size.
3. If a local Ollama server is already running, uses it.
4. If Ollama is installed but stopped, starts it.
5. If Ollama is missing, asks once, downloads the official Ollama release from GitHub, checks the SHA-256 hash, installs it, and starts it.
6. Downloads the model with live speed, ETA, and cancel support.
7. Creates a local copy with `num_ctx: 32768`, or 16K or 8K when memory is tight.
8. Checks that the model can make a coding tool call, then opens Abliterated Chat.

A custom `abliteratedModels.ollamaBaseUrl` that is not localhost is left alone. The extension will not install a second local runtime in that case.

## Chat

- **Not signed into GitHub or Copilot:** **Open Chat** opens built-in Abliterated Chat beside the editor. It talks to the local runtime, streams responses, and can use `list_files`, `search_files`, `read_file`, `edit_file`, and `write_file`. No account is needed.
- **Already signed into Copilot or VS Code Chat:** setup still creates a local 32K model copy, for example `abliterated-huihui-qwen3.5-9b-32k`. That copy is a normal Ollama model, so it can appear in the VS Code Chat model picker when the [Ollama extension](https://marketplace.visualstudio.com/items?itemName=Ollama.ollama) is installed. To open that path, run `Abliterated Models: Open VS Code Built-in Chat`.

## What stays hidden

Diagnostics, memory monitor, hardware simulator, model comparison, and export tools stay behind `abliteratedModels.showAdvancedTools`, which is off by default. Every tool is also in the Command Palette.

## Problems this handles

- `System message must be at the beginning.` See [common errors](common-errors.md#system-message-must-be-at-the-beginning).
- `exceeds the available context size (4096 tokens)` See [common errors](common-errors.md#exceeds-the-available-context-size-4096-tokens).
- Local coding chat without a GitHub or Copilot login.
- Picking an abliterated coding model that fits RAM or VRAM at 32K context.

## Requirements

- Visual Studio Code 1.96 or newer.
- Enough memory and disk for the recommended model. See [catalog and hardware fit](catalog.md).
- Network access on first run if Ollama or the model is not already on the computer.
