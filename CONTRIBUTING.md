# Contributing

You do not need a GPU or a running Ollama server to contribute. Most contributions are small JSON files checked automatically by `npm run verify`.

## Setup

```bash
npm install
npm run verify
```

`npm run verify` compiles the TypeScript, runs every unit test, and checks Markdown files and the CHANGELOG version.

## Pick up work

1. Open an [open issue](https://github.com/jeeem/abliterated-models/issues).
2. Comment that you want to work on it. Wait until a maintainer assigns it, or until nobody else has claimed it.
3. Work on one issue at a time. Open one pull request for that issue.
4. Keep `README.md` short. Put catalog tables, settings, and error details in `docs/`.
5. If you have not opened a pull request after 5 days, comment or the issue may be given to someone else.

Do not open several pull requests on the same day. Do not claim a pile of issues.

Good first issues are labeled `good first issue`. The review bar is in [docs/review.md](docs/review.md).

## Add a computer profile

1. Create a new JSON file in `test-cases/computers/` (for example `my-laptop-16gb.json`).
2. Add a matching expected pick file with the same name in `test-cases/picks/`.
3. Run `npm run verify` to check schema validation, expected ratings, and monotonicity.

You can scaffold both files with `npm run new-computer`.

## Add a model entry

1. Create a new JSON file in `catalog/models/`.
2. Fill in the real Hugging Face repo, exact `.gguf` filename, exact byte size, exact lowercase 64-character SHA-256 hash, and license.
3. Leave `memoryAtTestedContextBytes`, `testedContext`, and `testResult` as `null` unless you actually ran the measurement and can include the output in your pull request.
4. Update `docs/catalog.md` and `test-cases/picks/` if needed, then run `npm run verify`.
5. Run `npm run check-models` to confirm the file size and hash match Hugging Face.

## Docs

- `README.md`: install, click, start coding.
- `docs/how-it-works.md`: setup flow and chat behavior.
- `docs/catalog.md`: model table and default hardware picks.
- `docs/settings.md`: extension settings.
- `docs/common-errors.md`: exact error strings and what the extension does.
- `docs/architecture.md`: code layout.
- `docs/review.md`: merge and claim rules.

## Coding rules

- Keep `src/core/` free of `vscode` imports so all fit and pick logic stays fast and testable in plain Node.js.
- Avoid extra runtime npm dependencies. Prefer Node built-ins.
- Keep docs plain and direct, with no em dashes and no emojis.
- Keep `README.md` short: install, click, start coding. Put catalog tables, settings, and error details in `docs/`.
