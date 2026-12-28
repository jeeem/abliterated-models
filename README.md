# Abliterated Models for VS Code

Install a local abliterated coding model in one click and chat with your codebase in VS Code through Ollama. Works with or without GitHub Copilot.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![CI](https://github.com/jeeem/abliterated-models/actions/workflows/ci.yml/badge.svg)](https://github.com/jeeem/abliterated-models/actions/workflows/ci.yml)

```sh
code --install-extension jeeem.abliterated-models
```

![Abliterated Models sidebar and local codebase chat](media/preview.png)

## Works with or without GitHub Copilot

- **Not signed into GitHub or Copilot:** Click **Open Chat** and the built-in Abliterated Chat opens beside your editor. It talks directly to local Ollama, streams responses, and can list, search, read, and edit files in your open folder. No account is needed.
- **Already signed into Copilot or VS Code Chat:** 1-click setup creates a local Ollama copy with a 32K context window (for example `abliterated-huihui-qwen3.5-9b-32k`). That copy is a normal Ollama model, so it appears in the VS Code Chat model picker next to your existing models when the [Ollama extension](https://marketplace.visualstudio.com/items?itemName=Ollama.ollama) is installed. Your current Copilot setup stays as it is.

## How it works

1. Reads your computer's RAM, GPU, and free disk space.
2. Shows one sidebar card with the recommended model and a single **1-Click Install & Start** button, or **Open Chat** when the model is already installed.
3. Downloads the model with live speed, ETA, and cancel support.
4. Creates a local Ollama copy with `num_ctx: 32768`, or steps down to 16K or 8K when memory is tight, and handles the Qwen3.5 `System message must be at the beginning.` template error.
5. Opens Abliterated Chat with the workspace tools `list_files`, `search_files`, `read_file`, `edit_file`, and `write_file`.

Power tools (diagnostics, memory monitor, hardware simulator, model comparison, and export tools) stay hidden behind `abliteratedModels.showAdvancedTools`, which is off by default. Every tool is also available in the Command Palette.

## Problems this solves out of the box

- `System message must be at the beginning.` Setup checks the model's chat template for this guard and applies a patched template when Ollama accepts template overrides. When Ollama rejects the override, setup still creates the 32K copy and flags the model in Diagnostics. See [docs/common-errors.md](docs/common-errors.md#system-message-must-be-at-the-beginning).
- `exceeds the available context size (4096 tokens)` Ollama often defaults to a 4,096 token context. Setup creates a copy with `num_ctx: 32768`, or 16K or 8K in Auto mode when memory is tight. See [docs/common-errors.md](docs/common-errors.md#exceeds-the-available-context-size-4096-tokens).
- Using local Ollama models in VS Code without signing into GitHub or Copilot. Abliterated Chat connects straight to `http://127.0.0.1:11434` and never asks for an account.
- Picking an abliterated coding model that fits your exact RAM or VRAM at 32K context. The sidebar compares your usable memory and free disk against each catalog model before you download anything.

## Catalog and hardware fit

Sizes come from the files in [`catalog/models/`](catalog/models). Memory at 32K is the Ollama `/api/ps` size. Only the Huihui 9B entry has been measured; the others are estimates from the extension's fit formula.

| Model | Parameters | Download size | Memory at 32K context | Abliterated |
| --- | --- | --- | --- | --- |
| Huihui Qwen3.5 4B Abliterated (Q4_K_M) | 4B | 2.71 GB | 3.44 GB (estimated) | Yes |
| Huihui Qwen3.5 9B Abliterated (Q4_K_M) | 9B | 5.63 GB | 7.14 GB (measured) | Yes |
| Lukey03 Qwen3.5 9B Abliterated (Q4_K_M) | 9B | 5.63 GB | 7.15 GB (estimated) | Yes |
| Qwen3.5 9B Abliterated by mradermacher (Q4_K_M) | 9B | 5.63 GB | 7.15 GB (estimated) | Yes |
| Qwen3.5 9B Heretic v2 (Q4_K_M) | 9B | 5.63 GB | 7.15 GB (estimated) | Yes |
| HauhauCS Qwen3.5 9B Uncensored Aggressive (Q4_K_M) | 9B | 5.63 GB | 7.15 GB (estimated) | Yes |
| Qwen3.5 9B Base by Unsloth (Q4_K_M) | 9B | 5.68 GB | 7.21 GB (estimated) | No (baseline) |

Default picks from the hardware test cases in [`test-cases/`](test-cases):

| Computer | Default pick at 32K context |
| --- | --- |
| 8 GB RAM laptops (MacBook Air M1, Linux Intel laptop) | Huihui Qwen3.5 4B Abliterated |
| 10 GB RAM Windows laptop, CPU only | Huihui Qwen3.5 4B Abliterated |
| 32 GB RAM with only 9 GB free disk | Huihui Qwen3.5 4B Abliterated |
| 16 GB RAM and up (MacBook M2 and M4 16 GB, Linux CPU 16 GB, RTX 3060, RTX 4070, RX 7900 XTX, Mac Studio 64 GB) | Huihui Qwen3.5 9B Abliterated |
| 4 GB RAM cloud VM | No catalog model fits |

## Safety note

Abliterated models refuse fewer requests than standard models. Review generated code and edits before running them. To keep chat read-only, turn off `abliteratedModels.chat.allowFileEdits` in VS Code Settings.

## Requirements

- Visual Studio Code 1.96 or newer.
- [Ollama](https://ollama.com) installed and running locally.
- No GitHub or Copilot account required for Abliterated Chat. To use the model inside VS Code's built-in Chat, run `Abliterated Models: Open VS Code Built-in Chat` from the Command Palette.

## Settings

- `abliteratedModels.ollamaBaseUrl`: Local Ollama URL (default `http://127.0.0.1:11434`).
- `abliteratedModels.defaultContextTokens`: `8192`, `16384`, or `32768` (default `32768`).
- `abliteratedModels.preferFastMode`: Turn thinking off during checks for faster CPU or laptop responses (default `false`).
- `abliteratedModels.showStatusBarItem`: Show the active model switcher in the status bar (default `true`).
- `abliteratedModels.showAdvancedTools`: Show diagnostics, memory monitor, hardware simulator, and export tools in the sidebar (default `false`).
- `abliteratedModels.chat.includeActiveFile`: Include the active editor file or selection in Abliterated Chat turns (default `true`).
- `abliteratedModels.chat.allowFileEdits`: Allow Abliterated Chat to edit and write files inside the open workspace folder (default `true`).
- `abliteratedModels.chat.enableThinking`: Enable extended thinking in Abliterated Chat, which is slower but more thorough (default `false`).

## Troubleshooting

See [docs/common-errors.md](docs/common-errors.md) for exact error strings such as [`System message must be at the beginning.`](docs/common-errors.md#system-message-must-be-at-the-beginning), [`does not support tools`](docs/common-errors.md#does-not-support-tools), [`exceeds the available context size (4096 tokens)`](docs/common-errors.md#exceeds-the-available-context-size-4096-tokens), [`500 Internal Server Error: unable to load model`](docs/common-errors.md#500-internal-server-error-unable-to-load-model), and [`MODEL_NO_TOOLS_USED`](docs/common-errors.md#model_no_tools_used).

## Development

```bash
npm install
npm run verify
npm run check-models
```

Tests run without a GPU and without a live Ollama server. See [CONTRIBUTING.md](CONTRIBUTING.md) and [docs/architecture.md](docs/architecture.md).
