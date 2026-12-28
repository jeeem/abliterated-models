# Round 5: 100 New Feature Ideas (Top 5 Shipped in v0.4)

All 100 ideas below are new and distinct from Rounds 1, 2, 3, and 4.
Scored out of 100 across: 1-click UX (20), local coding pain (20), zero tracking (20), low upkeep (20), GPU-free testability (20).

## Top 5 Selected and Implemented in v0.4

1. **Catalog integrity auditor (96/100):** Pure `auditCatalogIntegrity(models)` verifies zero duplicate SHA-256 hashes, zero duplicate contextAlias names, zero duplicate ollamaTag values, and valid URLs across all catalog JSON files.
2. **Hardware-vs-Models Markdown matrix CLI `scripts/print-matrix.mjs` (95/100):** Zero-dependency `npm run matrix` script prints a clean Markdown compatibility table of all 15 computer profiles vs all 7 catalog models and their default picks.
3. **Release hygiene and CHANGELOG version-sync verifier (94/100):** Automated test + `scripts/check-docs.mjs` verifies `package.json` version matches the latest `CHANGELOG.md` heading, `LICENSE` and `SECURITY.md` exist, and zero em dashes or emojis appear in docs.
4. **Pure HTML XSS-escape module with adversarial tests (93/100):** `src/core/html-escape.ts` tested against script injection, attribute breakouts, and untrusted Ollama error payloads.
5. **Ollama `ollama.thinkingLevels` JSON snippet generator (92/100):** Pure `buildThinkingLevelsSnippet(modelName, level)` generates the exact VS Code User Settings JSON block for Ollama's official extension so CPU/laptop users can turn off thinking in 1 click.

## Group 1: Catalog Integrity and Schema Safety (1-10)
1. Catalog integrity auditor (duplicate SHA-256, contextAlias, ollamaTag) (96/100) [Implemented]
2. Enforce lowercase kebab-case filenames matching model.id in catalog/models/ (86/100)
3. Enforce computer profile filename matching profile.id in test-cases/computers/ (86/100)
4. Enforce pick test filename matching pickCase.computerId in test-cases/picks/ (86/100)
5. Reject fileBytes < 100 MB or > 500 GB as likely typos in schema validator (82/100)
6. Reject recommendedContext outside [4096, 262144] in schema validator (81/100)
7. Validate license against known SPDX allowlist (apache-2.0, mit, llama3, qwen) (80/100)
8. Validate ollamaTag starts with hf.co/ or matches valid Ollama repo:tag format (83/100)
9. Ensure every pick test case covers 100% of models in catalog/models/ (87/100)
10. Sort catalog files deterministically with ASCII codepoint order (84/100)

## Group 2: Contributor CLI and Documentation Automation (11-20)
11. Hardware-vs-Models Markdown matrix CLI scripts/print-matrix.mjs (95/100) [Implemented]
12. Script scripts/new-model.mjs that fetches HF tree/info and writes a validated model JSON (87/100)
13. Script scripts/sync-picks.mjs --check to detect outdated pick files after adding a model (85/100)
14. Script scripts/validate-json.mjs checking 2-space indentation on all JSON files (80/100)
15. Document npm run matrix and npm run new-computer in CONTRIBUTING.md (83/100)
16. Add --json output flag to scripts/print-matrix.mjs for CI consumption (78/100)
17. Add --model filter flag to scripts/check-models.mjs to verify a single model fast (82/100)
18. Add retry-once on transient Hugging Face HTTP 429/502 in scripts/check-models.mjs (83/100)
19. Support optional HF_TOKEN env var in scripts/check-models.mjs for CI rate limits (84/100)
20. Generate contributor summary stats (models count, profiles count, test count) (77/100)

## Group 3: Release Hygiene and CI Gates (21-30)
21. Release hygiene and CHANGELOG version-sync verifier (94/100) [Implemented]
22. Verify .vscodeignore excludes src/, tests/, test-cases/, and *.vsix (85/100)
23. Verify package.json main entry exists after npm run compile (86/100)
24. Verify media/icon.png is a valid PNG with 128x128 dimensions in tests (84/100)
25. Verify media/sidebar.svg is valid SVG under 4 KB in tests (82/100)
26. Verify all command IDs in package.json are registered in src/extension.ts (88/100)
27. Verify all configuration keys in package.json are read in src/extension.ts (87/100)
28. Verify zero TODO/FIXME/console.log markers in production src/ files (83/100)
29. Add GitHub Actions job testing Node 20 and Node 22 compatibility (81/100)
30. Add release checklist section to docs/release.md (80/100)

## Group 4: Security and XSS Defense (31-40)
31. Pure HTML XSS-escape module with adversarial tests (93/100) [Implemented]
32. Verify CSP nonce is freshly generated via crypto.randomBytes per webview load (86/100)
33. Verify webview script never uses eval, Function, or outerHTML (87/100)
34. Verify external URL opening only allows https://ollama.com and https://huggingface.co/ (89/100)
35. Verify model IDs passed from webview messages are matched against loaded catalog only (88/100)
36. Verify execFile calls in detect.ts never pass shell: true (90/100)
37. Verify no sensitive env vars are ever included in Setup Report (88/100)
38. Verify deleteInstalledModel rejects empty string or whitespace model names (85/100)
39. Verify createContextModel rejects numCtx <= 0 or NaN (85/100)
40. Add fuzz tests for malformed NDJSON lines in pullModel stream parser (86/100)

## Group 5: Ollama.ollama Integration Polish (41-50)
41. Ollama ollama.thinkingLevels JSON snippet generator (92/100) [Implemented]
42. Detect if user's VS Code version is below 1.127 (recommended by ollama-vscode for cancel) (80/100)
43. One-click "Copy thinkingLevels JSON" button in Diagnostics drawer (84/100)
44. Show exact model picker path: "Chat -> Model Picker -> Ollama -> <alias>" (85/100)
45. Detect if Ollama.ollama extension is installed but disabled (79/100)
46. Offer to run Ollama: Refresh Models command right after creating a context copy (86/100)
47. Detect mismatch between abliteratedModels.ollamaBaseUrl and ollama.host setting (84/100)
48. Link to Ollama: Diagnose Models command from Diagnostics troubleshooting section (81/100)
49. Show clear note that local models do not require ollama signin (83/100)
50. Document thinkingLevels workflow in docs/common-errors.md (81/100)

## Group 6: Multi-Quantization and Future Model Growth (51-60)
51. Support Q8_0 and Q5_K_M memory scaling ratios in src/core/fit.ts (82/100)
52. Support 14B and 32B models cleanly for 32 GB / 64 GB Macs and 24 GB GPUs (85/100)
53. Add Qwen3.5 14B abliterated candidate entry once verified on Hugging Face (83/100)
54. Add parameter-size badge (4B / 9B / 14B) on More models cards (79/100)
55. Prefer 14B over 9B automatically on 32 GB+ machines when tested (81/100)
56. Add model family filter (Qwen3.5, Llama, DeepSeek) when catalog grows past 15 models (76/100)
57. Support optional vision: boolean field in ModelEntry schema (77/100)
58. Show memory savings comparing Q4_K_M vs Q8_0 of same family (75/100)
59. Track base model lineage field in ModelEntry for transparency (78/100)
60. Add test verifying 64 GB Mac Studio prefers larger verified model when available (80/100)

## Group 7: Testing Infrastructure and Determinism (61-70)
61. Run all tests with TZ=UTC and deterministic timestamps (82/100)
62. Add fake-Ollama AbortController mid-stream cancel test (87/100)
63. Add fake-Ollama malformed JSON body test (85/100)
64. Add fake-Ollama trailing NDJSON line without newline test (84/100)
65. Add fake-Ollama 400 template fallback test verifying second /api/create succeeds (88/100)
66. Add monotonicity test across 8K, 16K, and 32K contexts simultaneously (86/100)
67. Add property test ensuring compareTwoModels is antisymmetric (84/100)
68. Add test verifying all test-cases/computers/*.json pass normalizeMachine without NaN (85/100)
69. Add test verifying formatSetupReport never contains em dashes or private paths (84/100)
70. Keep total npm test execution time under 1 second (85/100)

## Group 8: Documentation Craft (71-80)
71. Add quick 30-second GIF/screenshot placeholder checklist for Marketplace listing (78/100)
72. Add plain-English FAQ in docs/faq.md (abliterated vs base, privacy, GPU needs) (82/100)
73. Add "Why 32K context matters for VS Code coding" explainer in docs/ (81/100)
74. Add "How to uninstall cleanly" section to README.md (80/100)
75. Add table of supported OSes and hardware detection methods in docs/architecture.md (81/100)
76. Verify every internal Markdown link in README.md resolves to an existing file (86/100)
77. Keep README.md under 120 lines so Marketplace visitors read it in 20 seconds (84/100)
78. Add MIT badge and CI badge placeholders ready for repo launch (75/100)
79. Document exact permissions and zero-telemetry guarantee in README.md (83/100)
80. Document how to run the extension in VS Code Extension Development Host (F5) (82/100)

## Group 9: Marketplace and Discoverability (81-90)
81. Tune package.json galleryBanner color for clean VS Code Marketplace header (79/100)
82. Verify all 7 Marketplace keywords stay within VS Code's 5-keyword display priority (80/100)
83. Add bugs.url and homepage fields to package.json (81/100)
84. Add qna: "marketplace" field in package.json (76/100)
85. Add short 1-sentence displayName and description optimized for search (82/100)
86. Ensure extension icon has crisp contrast on both light and dark Marketplace themes (83/100)
87. Add .vscode/launch.json and .vscode/tasks.json for 1-press F5 contributor debugging (84/100)
88. Add Open VSX publishing notes alongside VS Code Marketplace in release checklist (80/100)
89. Keep VSIX file count lean and exclude map files in production package if desired (78/100)
90. Verify vsce package runs with zero warnings (84/100)

## Group 10: Long-Term Low-Upkeep Design (91-100)
91. Zero external runtime npm dependencies policy enforced in CI (89/100)
92. Keep devDependencies pinned to minimal set (@types/node, @types/vscode, typescript) (86/100)
93. Isolate all Ollama HTTP protocol logic in one file (src/ollama.ts) (87/100)
94. Isolate all OS shell detection logic in one file (src/detect.ts) (87/100)
95. Keep catalog files purely declarative JSON with zero executable code (88/100)
96. Automate weekly Hugging Face drift detection without auto-merging (86/100)
97. Require human review on all code and model-list PRs in CODEOWNERS template (82/100)
98. Keep every core module under 150 lines for easy contributor reading (85/100)
99. Support graceful degradation if Ollama adds new fields to /api/show or /api/ps (86/100)
100. Maintain a single npm run verify command as the source of truth for PR readiness (89/100)
