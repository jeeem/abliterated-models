# Round 2: 100 New Feature Ideas (Top 10 Shipped in v0.3)

All 100 ideas below are new and distinct from `docs/feature-ideas-50.md` and `CHANGELOG.md`.
Each idea is scored out of 100 across five goals (20 points each):
1. Streamlined 1-click default UX (zero clutter on the main card)
2. Solves real local coding pain
3. Zero backend, zero tracking, local-first privacy
4. Low ongoing upkeep
5. Fully testable without a GPU

## Top 10 Selected and Implemented in v0.3

1. **Disk-space and memory pre-flight guard before download starts (98/100):** Blocks accidental multi-GB pulls when disk or memory is short, with a clear reason and smaller-model fallback before touching Ollama.
2. **Workspace-size-aware context recommendation (96/100):** Inspects open workspace file count and largest file size to suggest 8K, 16K, or 32K (capped by machine memory).
3. **One-click "Switch & Warm Up" model preloader (95/100):** Preloads the active model into RAM/VRAM via Ollama `keep_alive` from the status bar or Command Palette so the first Chat prompt does not stall on cold load.
4. **Ollama semver compatibility and capability audit (94/100):** Pure version checker flags Ollama versions older than 0.17.6 (minimum recommended by Ollama for VS Code) inside Diagnostics.
5. **Orphan and stale extension-managed model detector (93/100):** Finds extension-tracked entries missing from Ollama or context copies whose base model was deleted, with 1-click cleanup in Diagnostics.
6. **Side-by-side 2-model comparator inside More models drawer (92/100):** Compares download size delta, coding memory delta, measured vs estimated status, and test status for any two catalog models.
7. **One-click Export Anonymized Computer Profile JSON (92/100):** Exports detected hardware as a schema-valid `test-cases/computers/<id>.json` ready for a GitHub PR with zero private paths or usernames.
8. **Offline-safe catalog and exponential-backoff health polling (91/100):** Keeps the bundled catalog usable offline and uses clean backoff when polling for Ollama recovery.
9. **Keyboard-accessible and high-contrast theme-native webview polish (91/100):** Adds ARIA landmarks, `aria-live` regions, focus-visible rings, and an automated accessibility + CSP test suite.
10. **Contributor scaffolding CLI `scripts/new-computer.mjs` (90/100):** Zero-dependency script generates schema-valid computer profile and expected pick JSON files from the real core engine.

## Group 1: Pre-Flight Safety and Download Guardrails (1-10)
1. Disk-space and memory pre-flight guard before download starts (98/100) [Implemented]
2. Concurrent pull lock preventing two simultaneous multi-GB downloads (84/100)
3. Pause-and-resume hint banner when VS Code reloads mid-download (80/100)
4. Warn when downloading over a metered or slow hotspot connection (74/100)
5. Checksums verification helper comparing local Ollama blob prefix against catalog (78/100)
6. Dry-run mode for 1-click setup showing exact API calls before running (76/100)
7. Warn if system temp directory has less free space than target Ollama models directory (79/100)
8. Detect read-only Ollama models directory permission errors cleanly (77/100)
9. Estimate peak RAM spike during initial GGUF mmap load (75/100)
10. Guard against installing a duplicate model already present under a different tag (82/100)

## Group 2: Workspace-Aware Coding Intelligence (11-20)
11. Workspace-size-aware context recommendation (96/100) [Implemented]
12. Detect primary workspace languages (TS/JS/Python/PHP/Go/Rust) for model notes (78/100)
13. Warn when open editor file alone exceeds half the active model context window (83/100)
14. Suggest 8K context automatically for single-file scratchpad windows with no folder open (80/100)
15. Read .vscode/settings.json to detect conflicting Ollama baseUrl settings (82/100)
16. Detect monorepo workspaces (>5,000 files) and recommend 32K context explicitly (79/100)
17. Quick token-budget estimator for the currently active editor file (81/100)
18. Show whether the active workspace has a test runner that local agent mode can invoke (74/100)
19. Remember preferred model per workspace folder in workspaceState (83/100)
20. Detect remote SSH or WSL workspace and warn about localhost port forwarding to Ollama (86/100)

## Group 3: Warmup, Speed and Runtime Lifecycle (21-30)
21. One-click "Switch & Warm Up" model preloader (95/100) [Implemented]
22. Measure and display cold-load time vs warm-token time during check (84/100)
23. Status bar indicator showing whether the active model is currently loaded in /api/ps (85/100)
24. Unload all loaded Ollama models in one click from Command Palette (82/100)
25. Detect CPU-only fallback on machines that have an NVIDIA GPU (missing CUDA driver) (86/100)
26. Show VRAM vs RAM offload split percentage from /api/ps size_vram / size (85/100)
27. Quick benchmark button running a fixed 50-token prompt to measure local tokens/sec (83/100)
28. Warn when another large model is already loaded in /api/ps before loading a 9B model (86/100)
29. Configurable warm-up keep_alive preset (5m, 10m, 30m) (79/100)
30. Automatic unload reminder when switching from a 9B model to a 4B model (77/100)

## Group 4: Ollama Compatibility and Health Resilience (31-40)
31. Ollama semver compatibility and capability audit (94/100) [Implemented]
32. Offline-safe catalog and exponential-backoff health polling (91/100) [Implemented]
33. Detect custom OLLAMA_HOST environment variable mismatch with extension setting (85/100)
34. Detect Ollama running inside Docker/Podman container with restricted memory cgroups (78/100)
35. Parse Ollama HTTP 404 model-not-found vs HTTP 500 runner-crash distinctly (84/100)
36. Detect Apple Silicon Rosetta x64 VS Code running on arm64 Mac (80/100)
37. Validate user-configured ollamaBaseUrl format (http/https localhost warning for remote URLs) (87/100)
38. Show Ollama API latency ping in Diagnostics drawer (79/100)
39. Detect stale /api/tags cache after external terminal ollama pull (80/100)
40. Graceful timeout setting for slow CPU tool-call checks (83/100)

## Group 5: Cleanup, Hygiene and Safe Storage Management (41-50)
41. Orphan and stale extension-managed model detector (93/100) [Implemented]
42. Total disk usage summary of all extension-managed Ollama models (84/100)
43. One-click prune of unused old context copies (e.g. old 16K copy after upgrading to 32K) (83/100)
44. Show last-used timestamp for each extension-managed model (76/100)
45. Clear cached check results button in Diagnostics (75/100)
46. Warn if user has 3+ copies of the same base GGUF taking extra metadata slots (77/100)
47. Dry-run cleanup preview listing exact Ollama tags to be deleted (80/100)
48. Export list of currently installed local Ollama tags as plain text (74/100)
49. Confirm before deleting the currently active status-bar model (82/100)
50. Automatically clear activeModel in globalState if that tag was deleted externally (84/100)

## Group 6: Model Comparison and Catalog Transparency (51-60)
51. Side-by-side 2-model comparator inside More models drawer (92/100) [Implemented]
52. Plain-English "Why this model won" tooltip on the hero card (84/100)
53. Quantization explainer note (Q4_K_M vs Q8_0 memory/quality tradeoff) in docs (79/100)
54. Badge distinguishing abliterated, heretic, and base reference models clearly (81/100)
55. Show exact catalog SHA-256 short prefix (first 12 hex chars) on model cards (78/100)
56. Filter catalog by parameter size bucket (4B, 9B, 14B+) (79/100)
57. Highlight models with measured /api/ps memory vs estimated memory (83/100)
58. Show minimum RAM required badge for every model even when rated Too big (82/100)
59. Link directly to the specific GGUF file blob page on Hugging Face (77/100)
60. Sort catalog by lowest memory footprint at current context size (81/100)

## Group 7: Accessibility, Theme Polish and Ergonomics (61-70)
61. Keyboard-accessible and high-contrast theme-native webview polish (91/100) [Implemented]
62. Escape key collapses open search filter and returns focus to hero button (78/100)
63. Reduced-motion respect via prefers-reduced-motion media query (80/100)
64. Compact narrow-sidebar layout (<260px width) without horizontal overflow (84/100)
65. Screen-reader friendly status announcements on check pass/fail (85/100)
66. High-contrast VS Code hc-black and hc-light badge border overrides (83/100)
67. Clear empty-state message when search/filter matches zero models with 1-click Reset Filter (82/100)
68. Preserve open/closed state of the three drawers across webview refreshes (84/100)
69. Copy model Ollama tag button on each card for quick terminal use (79/100)
70. Localized number formatting for GB and token counts (76/100)

## Group 8: Contributor and Community Acceleration (71-80)
71. One-click Export Anonymized Computer Profile JSON (92/100) [Implemented]
72. Contributor scaffolding CLI scripts/new-computer.mjs (90/100) [Implemented]
73. Contributor scaffolding CLI scripts/new-model.mjs fetching HF metadata automatically (86/100)
74. Automated catalog duplicate-SHA256 detector in schema tests (84/100)
75. Automated check that every model contextAlias is unique across catalog (85/100)
76. PR checklist comment template verifying no fabricated testResult fields (79/100)
77. Matrix summary script printing a Markdown table of all 15 computers vs all 7 models (83/100)
78. Validation check ensuring all test-case JSON files use 2-space formatted JSON (76/100)
79. Good-first-issue generator doc listing missing popular hardware profiles (e.g. M4 Max, RTX 5070) (78/100)
80. Zero-dependency JSON schema export for editor autocomplete in catalog/models/*.json (82/100)

## Group 9: Chat Handoff and Prompt Quality (81-90)
81. Copy recommended coding system prompt snippet for local 9B models (80/100)
82. Check whether Ollama.ollama extension settings point to the same ollamaBaseUrl (84/100)
83. Detect if Ollama.ollama inference timeout is too short (<5 min) for CPU-only machines (82/100)
84. One-click open Ollama.ollama settings directly from Diagnostics (80/100)
85. Show which Ollama tag name to select inside VS Code Chat model picker after setup (86/100)
86. Quick 2-turn tool-call check option (read_file + follow-up answer) for deeper verification (81/100)
87. Warn when model emits markdown-wrapped tool JSON instead of structured tool_calls (83/100)
88. Detect think-tag leakage inside tool arguments during check (81/100)
89. Optional custom check prompt setting for power users testing domain tools (74/100)
90. Show clear note on how to disable thinking in ollama.thinkingLevels setting (85/100)

## Group 10: Security, Packaging and Release Hygiene (91-100)
91. Automated check that package.json has zero runtime dependencies in CI (88/100)
92. Automated check that .vsix size stays under 500 KB (84/100)
93. Strict CSP audit test verifying no inline event handlers (onclick=) in webview HTML (87/100)
94. Verify no secret-like tokens or local absolute paths leak into git-tracked files (85/100)
95. Deterministic file sorting in loadCatalogFromDir across OS locales (81/100)
96. Validate ollamaBaseUrl rejects non-http/https schemes (like file://) (86/100)
97. Automated check that package.json version matches latest heading in CHANGELOG.md (83/100)
98. Verify LICENSE and SECURITY.md are included in packaged VSIX manifest (82/100)
99. Unit test verifying webview escapeHtml blocks XSS payloads in model names/errors (86/100)
100. Release checklist doc for Jimmy covering GitHub repo creation and Marketplace publish (82/100)
