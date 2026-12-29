# Settings

- `abliteratedModels.ollamaBaseUrl`: Local runtime URL (default `http://127.0.0.1:11434`). Leave this on the default unless you already run Ollama somewhere else.
- `abliteratedModels.defaultContextTokens`: `8192`, `16384`, or `32768` (default `32768`).
- `abliteratedModels.preferFastMode`: Turn thinking off during checks for faster CPU or laptop responses (default `false`).
- `abliteratedModels.showStatusBarItem`: Show the active model switcher in the status bar (default `true`).
- `abliteratedModels.showAdvancedTools`: Show diagnostics, memory monitor, hardware simulator, and export tools in the sidebar (default `false`).
- `abliteratedModels.chat.includeActiveFile`: Include the active editor file or selection in Abliterated Chat turns (default `true`).
- `abliteratedModels.chat.allowFileEdits`: Allow Abliterated Chat to edit and write files inside the open workspace folder (default `true`).
- `abliteratedModels.chat.enableThinking`: Enable extended thinking in Abliterated Chat, which is slower but more thorough (default `false`).

## Development

```bash
npm install
npm run verify
npm run check-models
```

Tests run without a GPU and without a live Ollama server. See [CONTRIBUTING.md](../CONTRIBUTING.md) and [architecture.md](architecture.md).
