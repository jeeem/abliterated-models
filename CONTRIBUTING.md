# Contributing

You do not need a GPU or a running Ollama server to contribute. Most contributions are small JSON files checked automatically by `npm run verify`.

## Setup

```bash
npm install
npm run verify
```

`npm run verify` compiles the TypeScript, runs every unit test, and checks Markdown files and the CHANGELOG version.

## Add a computer profile

1. Create a new JSON file in `test-cases/computers/` (for example `my-laptop-16gb.json`).
2. Add a matching expected pick file with the same name in `test-cases/picks/`.
3. Run `npm run verify` to check schema validation, expected ratings, and monotonicity.

You can scaffold both files with `npm run new-computer`.

## Add a model entry

1. Create a new JSON file in `catalog/models/`.
2. Fill in the real Hugging Face repo, exact `.gguf` filename, exact byte size, exact lowercase 64-character SHA-256 hash, and license.
3. Leave `memoryAtTestedContextBytes`, `testedContext`, and `testResult` as `null` unless you actually ran the measurement and can include the output in your pull request.
4. Update `test-cases/picks/` if needed and run `npm run verify`.
5. Run `npm run check-models` to confirm the file size and hash match Hugging Face.

## Coding rules

- Keep `src/core/` free of `vscode` imports so all fit and pick logic stays fast and testable in plain Node.js.
- Avoid extra runtime npm dependencies. Prefer Node built-ins.
- Keep docs plain and direct, with no em dashes and no emojis.
- Keep `README.md` short: install, click, start coding. Put catalog tables, settings, and error details in `docs/`.
