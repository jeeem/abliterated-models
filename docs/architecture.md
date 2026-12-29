# Architecture

The codebase separates pure decision logic from VS Code and Ollama I/O.

## Modules

- `src/core/schema.ts`: Types and runtime validation for model catalog files, computer profiles, and pick test cases.
- `src/core/machine.ts`: Converts raw RAM, GPU, and free disk readings into normalized usable memory. Guarantees monotonicity so larger hardware of the same type never gets a lower usable memory score.
- `src/core/fit.ts`: Decides `works-for-coding`, `chat-only`, or `too-big` with a plain-English reason based on 32K context memory, safety margin, free disk headroom, and tool support.
- `src/core/pick.ts`: Sorts evaluated models and chooses the best default coding model.
- `src/ollama.ts`: Thin HTTP client for Ollama (`/api/version`, `/api/tags`, `/api/show`, streaming `/api/pull` with cancel, `/api/create` for `num_ctx`, guarded `/api/delete`, and `/api/chat`).
- `src/core/ollama-bootstrap.ts`: Pure planning for use, start, or install of the local runtime, plus official download URL and checksum helpers.
- `src/ollama-runtime.ts`: Finds, starts, or installs official Ollama, then waits for the local API.
- `src/detect.ts`: OS-specific hardware detection for macOS, Windows, and Linux with safe fallbacks.
- `src/check.ts`: Runs a quick capability and coding tool-call check against an installed Ollama model.
- `src/panel.ts`: Sidebar webview UI.
- `src/extension.ts`: Extension entry point, status bar switcher, commands, and `globalState` tracking.
