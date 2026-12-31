# Changelog

## 0.9.1 - 2026-12-30

- Fixed Abliterated Chat failing with `Invalid array length` when rendering streamed replies.
- Rewrote inline markdown rendering so long replies with many code spans no longer freeze the extension host.
- Made chat rendering fall back to plain text if markdown conversion fails, and accepted non-string Ollama content chunks.

## 0.9.0 - 2026-12-29

- Made **1-Click Install & Start** work on a fresh machine: use Ollama if it is already running, start it if it is installed, or install the official Ollama release after one confirmation if it is missing.
- Verified Ollama downloads against the official GitHub `sha256sum.txt` file and refused non-HTTPS or non-GitHub download hosts.
- Kept a custom non-local `ollamaBaseUrl` unchanged. The extension does not install a second local runtime in that case.
- Showed the recommended model and 1-click button even when the local runtime is not running yet.
- Shortened `README.md` to install, click, and start coding. Moved how-it-works, catalog, and settings details into `docs/how-it-works.md`, `docs/catalog.md`, and `docs/settings.md`.
- Updated contributor docs, issue forms, and the pull request template so new work keeps the README short and points catalog changes at `docs/catalog.md`.

## 0.8.3 - 2026-12-28

- Added `.github/workflows/publish.yml` so a `vX.Y.Z` tag runs verify, packages one dependency-free `.vsix`, publishes to the Visual Studio Marketplace with GitHub OIDC trusted publishing, creates a GitHub Release with CHANGELOG notes, and optionally publishes the same `.vsix` to Open VSX when the `OVSX_PUBLISH_ENABLED` repository variable is `true`.
- Rewrote the Marketplace description to lead with 1-click local abliterated coding models and zero-login codebase chat, and to state that it works with or without GitHub Copilot.
- Expanded `keywords` to 20 search terms and added `galleryBanner`, `homepage`, `bugs`, and `qna` metadata.
- Updated walkthrough step 3 so it points to **Open Chat** and the built-in Abliterated Chat, which needs no GitHub or Copilot login.
- Rewrote `README.md` around the exact errors and searches people use, added a "Works with or without GitHub Copilot" section, a catalog and hardware fit table built from `catalog/models/` and `test-cases/`, the full settings list, and a preview image (`media/preview.png`).
- Fixed the stale README safety note that told users to uncheck **Allow file edits** in the chat bar; file edits are now controlled by `abliteratedModels.chat.allowFileEdits` in Settings.
- Trimmed the packaged `.vsix` with `.vscodeignore` by excluding internal brainstorm docs, scripts, test cases, source maps, and GitHub files.
- Added CI (`npm ci` and `npm run verify`) and kept the weekly catalog check against Hugging Face.
- Updated `CONTRIBUTING.md`, added YAML issue forms for computer profiles and catalog models, and added `docs/launch-metadata.md` with the draft repo description, topics, and starter issues.

## 0.8.2 - 2026-12-28

- Streamlined the Local Codebase Chat composer by removing the three checkboxes (Include active file, Allow file edits, Thinking) so only the auto-growing message box and Send/Stop button remain, with a quiet Settings button in the header.
- Moved chat options into VS Code Settings (`abliteratedModels.chat.includeActiveFile` default `true`, `abliteratedModels.chat.allowFileEdits` default `true`, `abliteratedModels.chat.enableThinking` default `false`), read live on every turn without reloading.
- Added automatic context compaction (`src/core/context-compact.ts`) wired into `src/core/chat-engine.ts` before every Ollama `/api/chat` request: older bulky tool outputs are compacted first while recent turns stay intact, and very long threads cleanly trim oldest turns with a recap note so conversations stay fast past 32K tokens.

## 0.8.1

- Fixed a webview startup race where the sidebar could stay stuck on "Checking your setup..." after reloading VS Code. The sidebar script now sends an initial refresh handshake on load and refreshes when becoming visible.

## 0.8.0 - 2026-12-28

- Added a built-in zero-login Local Codebase Chat panel (`src/chat-panel.ts`, `src/core/chat-engine.ts`, `src/core/workspace-tools.ts`, `src/core/chat-markdown.ts`) that talks directly to Ollama with streaming responses and no GitHub or Copilot sign-in.
- Added 5 workspace-scoped codebase tools with path-traversal protection: `list_files`, `search_files`, `read_file`, `edit_file`, and `write_file`, plus a toggle to disable file edits for read-only exploration.
- Wired `Open Chat` in the sidebar and `abliteratedModels.openChat` to open the built-in Abliterated Chat panel beside the editor, and added `Abliterated Models: Open VS Code Built-in Chat` (`abliteratedModels.openVscodeChat`) in the Command Palette as an optional alternative.
- Removed the default sidebar prompt for the optional `Ollama.ollama` extension since the built-in chat connects directly to Ollama.

## 0.7.0 - 2026-12-25

- Simplified the default sidebar to a clean 1-click flow: model title, one plain status line, full-width primary action button ("Open Chat" or "1-Click Install & Start"), and a quiet footer with "Switch model" and "Settings".
- Fixed already-installed model detection so Ollama tags ending in `:latest` and empty VS Code state immediately open in Ready mode with "Open Chat" instead of prompting to reinstall.
- Eliminated horizontal scrolling at narrow sidebar widths with `overflow-x: hidden`, `box-sizing: border-box`, `min-width: 0`, and `overflow-wrap: anywhere`.
- Moved Diagnostics, Memory monitor, Hardware simulator, and export drawers behind the `abliteratedModels.showAdvancedTools` setting (default `false`); all commands remain available in the Command Palette.

## 0.6.0 - 2026-12-24

### Rounds 9, 10, 11, and 12 (400 new ideas, Top 20 implemented)
- **Round 9 (Local Benchmarking, KV-Cache Math & Thermal/Battery Awareness):** Added KV-cache quantization memory estimator (`src/core/kv-cache.ts`), OS-specific Ollama environment variable generator (`src/core/ollama-env.ts`), token throughput and latency benchmarker (`src/core/bench-stats.ts`), laptop battery and quiet-fan profile advisor (`src/core/power-profile.ts`), and context-to-latency prefill predictor (`src/core/prefill-estimate.ts`).
- **Round 10 (Security, Integrity & Air-Gapped Verification):** Added OS-native GGUF SHA-256 verification command builder (`src/core/checksum-verify.ts`), model license compliance classifier (`src/core/license-check.ts`), automatic diagnostic PII/path/token redactor (`src/core/redact.ts`, wired into `formatSetupReport`), Jinja chat template safety and tool-block linter (`src/core/template-lint.ts`), and deterministic air-gapped GGUF transfer manifest generator (`src/core/airgap-manifest.ts`).
- **Round 11 (Multi-Model Coding Workflows & Workspace Intelligence):** Added coding task-to-model router (`src/core/task-router.ts`), multi-file context priority packer (`src/core/context-packer.ts`), model capability badge matrix (`src/core/capabilities.ts`), zero-redownload Ollama alias migration planner (`src/core/alias-planner.ts`), and side-by-side local benchmark Markdown comparator (`src/core/bench-compare.ts`).
- **Round 12 (Developer Ergonomics, CI Quality Gates & Maintainability):** Added catalog freshness auditor and CLI (`src/core/catalog-freshness.ts`, `scripts/audit-catalog.mjs`, `npm run audit-catalog`), extension settings schema validator (`src/core/settings-validate.ts`), 0-100 local coding readiness scorecard (`src/core/readiness-score.ts`), hardware change detector (`src/core/hardware-diff.ts`), and release catalog summary generator (`src/core/release-summary.ts`).
- Wired `Copy Ollama Env`, `Copy Air-Gap Manifest`, and `Recommend Best Installed Model for Task` into the Command Palette and collapsed Advanced drawer while keeping the default 1-click sidebar uncluttered.

## 0.5.0 - 2026-12-24

### Rounds 6, 7, and 8 (300 new ideas, Top 15 implemented)
- **Round 6 (Runtime Diagnostics, Prompting & Modelfile Intelligence):** Added reproducible Ollama Modelfile generator (`src/core/modelfile.ts`), token-efficient coding system prompt presets (`src/core/system-prompts.ts`), hardware-aware runtime parameter and keep-alive tuner (`src/core/runtime-params.ts`), tool-call response analyzer and latency grader (`src/core/tool-audit.ts`), and context window headroom calculator (`src/core/context-headroom.ts`).
- **Round 7 (Cross-Platform Recovery & Lifecycle Resilience):** Added OS-aware Ollama daemon start command resolver (`src/core/daemon-cmd.ts`), offline model digest and drift comparator (`src/core/digest-drift.ts`), disk cleanup savings planner (`src/core/cleanup-plan.ts`), pull failure classifier and bounded backoff planner (`src/core/pull-retry.ts`), and strict Ollama tag sanitizer and parser (`src/core/tag-sanitize.ts`).
- **Round 8 (Catalog Intelligence & Workflow Automation):** Added GGUF quantization tradeoff estimator (`src/core/quant-tradeoff.ts`), hardware upgrade impact advisor (`src/core/upgrade-advisor.ts`), multi-profile recommendation diff CLI (`src/core/pick-diff.ts`, `scripts/diff-picks.mjs`, `npm run diff-picks`), offline bash/PowerShell setup bundle generator (`src/core/setup-bundle.ts`), and catalog coverage and hardware-gap analyzer (`src/core/catalog-coverage.ts`, `npm run matrix -- --coverage`).

## 0.4.0 - 2026-12-24

### Rounds 3, 4, and 5 (300 new ideas, Top 15 implemented)
- **Round 3 (Runtime Safety & Clarity):** Added strict `ollamaBaseUrl` scheme and localhost privacy validator (`src/core/url-guard.ts`), `/api/ps` VRAM vs RAM offload split labels (`src/core/offload.ts`), concurrent multi-GB pull lock (`src/core/pull-lock.ts`), pre-download speed tier predictor (`src/core/speed-tier.ts`), and external-deletion active-model healer (`src/core/active-heal.ts`).
- **Round 4 (Storage & Workspace Safety):** Added extension-managed total disk footprint calculator (`src/core/storage.ts`), loaded-memory conflict warning (`src/core/memory-conflict.ts`), pre-click download time estimator (`src/core/eta-estimate.ts`), active editor file token-budget estimator (`src/core/token-budget.ts`), and SSH/WSL/container localhost port-forwarding hint detector (`src/core/remote-env.ts`).
- **Round 5 (Catalog & Release Hygiene):** Added catalog uniqueness/integrity auditor (`src/core/catalog-audit.ts`), hardware-vs-models Markdown matrix CLI (`scripts/print-matrix.mjs`, `npm run matrix`), automated CHANGELOG version-sync and zero-emoji release hygiene check (`scripts/check-docs.mjs`), pure XSS-escape helper (`src/core/html-escape.ts`), and Ollama `ollama.thinkingLevels` JSON snippet generator (`src/core/thinking-snippet.ts`).

## 0.3.0 - 2026-12-24

### Round 2 Top 10 Improvements (from 100 ideas in docs/feature-ideas-round-2.md)
- Added pre-flight disk and memory guard (`src/core/preflight.ts`) before multi-GB downloads start, with smaller-model fallback suggestion.
- Added workspace-size-aware context recommendation (`src/core/workspace-context.ts`) capped by machine memory.
- Added one-click "Switch & Warm Up" model preloader (`warmUpModel` in `src/ollama.ts`, Diagnostics button, and Command Palette command).
- Added Ollama semver compatibility check (`src/core/version-check.ts`) flagging versions older than 0.17.6 in Diagnostics.
- Added orphan and stale extension-managed model detector (`src/core/orphans.ts`) with one-click cleanup in Diagnostics.
- Added side-by-side 2-model comparator (`src/core/compare.ts`) inside the collapsed More models drawer.
- Added one-click Export Anonymized Computer Profile JSON (`src/core/export-profile.ts`) for GitHub PRs.
- Added offline-safe catalog messaging and bounded exponential-backoff health polling (`src/core/health-poll.ts`) when Ollama is stopped.
- Added keyboard-accessible ARIA landmarks, `aria-live` regions, `:focus-visible` outlines, high-contrast theme border fallbacks, and automated accessibility/CSP tests (`tests/webview-a11y.test.ts`).
- Added contributor scaffolding CLI `scripts/new-computer.mjs` (`npm run new-computer`) generating schema-valid computer and pick JSON files.

## 0.2.0 - 2026-12-24

### Streamlined 1-Click Default UI
- Replaced the crowded default view with a single "Recommended for your computer" hero card and one primary "1-Click Install & Set Up" button that pulls the model, creates a context-configured copy with an auto-patched template, runs the tool-call check, and switches to "Open Chat".
- Grouped secondary tools into three collapsed drawers: "More models", "Diagnostics & Memory", and "Advanced".

### Core and Reliability Improvements
- Added `src/core/template-fix.ts` to detect and patch the Qwen3.5 `System message must be at the beginning.` Jinja template error during local copy creation.
- Added `src/diagnostics.ts` to check Ollama status, detect `Ollama.ollama` VS Code extension (with 1-click install), and audit local models.
- Added Fast coding mode (`think: false`) toggle for faster tool checks on CPU and laptops.
- Added Context size selector (`Auto / 32K / 16K / 8K`) with smart automatic downgrade when 32K barely misses memory.
- Added Hardware "What if" simulator (`applyHardwareOverride`) with Reset.
- Added live Ollama `/api/ps` memory monitor and one-click Unload button.
- Added "Test any installed model" runner in sidebar and Command Palette.
- Added anonymized `Copy Setup Report` Markdown formatter (`src/core/report.ts`).
- Added catalog filter pills, search box, sort modes, Hugging Face and license links, Copy CLI command fallback, pull speed/ETA tracker, collision-safe aliases, and one-click Fix & Retry error recovery.
- Added safe removal confirmation dialog showing exact disk space freed.
- Added VS Code Getting Started Walkthrough, Command Palette 1-Click Quick Setup, and new `abliteratedModels.*` settings.
- Expanded verified Hugging Face catalog to 7 models (adding Heretic v2 and HauhauCS Qwen3.5 9B Q4_K_M) and computer test matrix to 15 profiles.
- Added `scripts/check-models.mjs`, `scripts/check-docs.mjs`, `docs/common-errors.md`, `docs/feature-ideas-50.md`, and strict local-only privacy audit tests.

## 0.1.0 - 2026-12-24

- Initial release with hardware fit checks, 5 verified Hugging Face models, 10 computer profiles, Ollama pull/context/check integration, and automated test suite.
