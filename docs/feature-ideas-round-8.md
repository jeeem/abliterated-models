# Round 8: 100 New Feature Ideas (Top 5 Shipped in v0.5)

All 100 ideas below are new and distinct from Rounds 1 through 7.
Scored out of 100 across: 1-click UX (20), local coding pain (20), zero tracking (20), low upkeep (20), GPU-free testability (20).

## Top 5 Selected and Implemented in v0.5

1. **GGUF quantization tradeoff estimator (96/100):** Pure `estimateQuantTradeoff(baseFileBytes, fromQuant, toQuant)` estimates file size, memory footprint, and relative quality/speed impact across `Q2_K` through `Q8_0` so users understand quantization tradeoffs.
2. **Hardware upgrade impact advisor (95/100):** Pure `adviseHardwareUpgrade(machine, catalogModels)` computes the smallest realistic RAM/VRAM or disk bump that unlocks a better coding model or higher context tier on the user's machine.
3. **Multi-profile recommendation diff CLI (94/100):** Pure `diffPickSnapshots(before, after)` plus `scripts/diff-picks.mjs` (`npm run diff-picks`) evaluates all 15 computer profiles and reports any expected vs actual recommendation shifts for catalog PR reviews.
4. **Offline setup bundle script generator (93/100):** Pure `buildOfflineSetupScript(model, targetContext, os)` generates a self-contained bash (macOS/Linux) or PowerShell (Windows) script to pull, configure context, and verify the model on headless or air-gapped machines.
5. **Catalog coverage and hardware-gap analyzer (92/100):** Pure `analyzeCatalogCoverage(computers, models)` measures coverage across all hardware tiers (8GB, 16GB, 24GB, 36GB+, CPU-only, low-disk) and surfaces underserved tiers.

## Group 1: Quantization Education and Tradeoffs (1-10)
1. GGUF quantization tradeoff estimator across Q2_K to Q8_0 (96/100) [Implemented]
2. Explain why Q4_K_M is the default coding quality-to-RAM sweet spot (85/100)
3. Warn when Q2_K quantization risks degrading tool-call JSON accuracy (86/100)
4. Estimate exact GB saved by dropping from Q8_0 to Q4_K_M for a given model (84/100)
5. Estimate exact GB added by upgrading from Q4_K_M to Q6_K on 32GB+ machines (83/100)
6. Parse quantization tag automatically from GGUF filename or ollamaTag (84/100)
7. Show bits-per-weight reference table inside More models comparator (81/100)
8. Highlight when a smaller parameter model at Q6_K beats a larger one at Q2_K (82/100)
9. Support IQ4_XS and Q4_0 bit-width lookup in quant estimator (80/100)
10. Keep quant ratio table pure and easy to extend as new GGUF quants emerge (83/100)

## Group 2: Hardware Upgrade and Planning Advice (11-20)
11. Hardware upgrade impact advisor computing smallest RAM or disk unlock (95/100) [Implemented]
12. Tell low-disk users the exact GB to free to unlock their top-fit model (89/100)
13. Show which model becomes newly available if RAM increases to next standard tier (86/100)
14. Clearly report when the current machine already unlocks the top catalog model (87/100)
15. Never recommend buying hardware when freeing disk space alone fixes the block (88/100)
16. Compare current usable memory against next catalog model threshold in GB (84/100)
17. Surface upgrade advisor insight inside collapsed Advanced What-if drawer (85/100)
18. Test upgrade advisor across all 15 computer profiles for monotonic sanity (86/100)
19. Account for unified memory 67% usable ratio when advising Mac RAM tiers (83/100)
20. Keep advice strictly factual and math-driven with zero affiliate links (90/100)

## Group 3: Catalog PR Review and Regression Tooling (21-30)
21. Multi-profile recommendation diff CLI scripts/diff-picks.mjs (94/100) [Implemented]
22. Exit non-zero in diff-picks CLI when any pick expectation diverges (89/100)
23. Print concise Markdown diff table of changed recommendations for PR descriptions (86/100)
24. Support --json output flag in diff-picks for GitHub Actions annotations (83/100)
25. Highlight newly promoted vs demoted models across all 15 profiles (84/100)
26. Verify deterministic tie-breaking when two models have equal fit score (87/100)
27. Check that adding a new larger model never breaks 8GB laptop recommendations (88/100)
28. Show per-profile context tier changes (e.g. 16K -> 32K) in pick diffs (84/100)
29. Run diff-picks as part of contributor checklist before opening catalog PRs (85/100)
30. Keep diff-picks under 100 lines with zero external CLI dependencies (86/100)

## Group 4: Headless, CI, and Air-Gapped Setup Scripts (31-40)
31. Offline setup bundle script generator for bash and PowerShell (93/100) [Implemented]
32. Include curl verification step in generated script to confirm Ollama responds (86/100)
33. Use set -euo pipefail in generated bash setup scripts for safe execution (88/100)
34. Use $ErrorActionPreference = "Stop" in generated PowerShell scripts (87/100)
35. Embed exact ollama pull and ollama create steps with sanitized tags (88/100)
36. Wire Copy Offline Setup Script command into Command Palette and Advanced drawer (85/100)
37. Include comments explaining each step in plain English inside generated script (82/100)
38. Allow targeting custom OLLAMA_HOST inside generated setup script (83/100)
39. Verify generated bash and PowerShell scripts contain zero unescaped injection chars (87/100)
40. Support copying setup script for any catalog model, not only the top pick (81/100)

## Group 5: Catalog Coverage and Gap Analysis (41-50)
41. Catalog coverage and hardware-gap analyzer across all computer profiles (92/100) [Implemented]
42. Print coverage summary via npm run matrix -- --coverage flag (86/100)
43. Report percentage of profiles achieving 32K vs 16K vs 8K context (85/100)
44. Surface hardware tiers with zero fits-well models as priority catalog gaps (87/100)
45. Count how many models each computer profile can run comfortably (83/100)
46. Detect redundant models that win zero profiles and differ by under 5% size (82/100)
47. Track minimum RAM and minimum disk needed across the entire catalog (84/100)
48. Flag if tiny-vm or 8GB profile loses all runnable models after a catalog edit (88/100)
49. Compute catalog diversity metrics (families, parameter sizes, licenses) (81/100)
50. Run coverage analyzer in unit tests to guarantee healthy baseline coverage (86/100)

## Group 6: Model Provenance and Supply-Chain Transparency (51-60)
51. Display exact Hugging Face author, repo, and GGUF filename clearly (85/100)
52. Show short 12-char SHA-256 prefix with full copyable hash in More models (83/100)
53. Distinguish abliterated method tags (heretic, huihui, hauhaucs) in catalog notes (82/100)
54. Show last-verified date per catalog model so users see catalog freshness (84/100)
55. Warn if any catalog model is older than 180 days without re-verification (81/100)
56. Verify every catalog model license string matches an open-weight license (85/100)
57. Keep zero executable scripts or postinstall hooks in package.json (89/100)
58. Document exact SHA-256 verification workflow for community model PRs (83/100)
59. Provide 1-click copy HF model card URL for manual inspection (80/100)
60. Keep catalog schema strict against unknown or misspelled top-level fields (86/100)

## Group 7: Developer Workflow and Editor Integration (61-70)
61. QuickPick action to copy active model name to clipboard in 1 keypress (82/100)
62. QuickPick action to open Ollama official VS Code extension settings (83/100)
63. Status bar click opens fast model switcher without opening the full sidebar (85/100)
64. Surface active file language and token budget neatly inside Diagnostics (84/100)
65. Provide Command Palette command to print Diagnostics summary to OutputChannel (81/100)
66. Support switching active model directly from More models drawer row (84/100)
67. Show badge when active model matches the hardware-recommended top pick (82/100)
68. Preserve expanded/collapsed state of drawers across sidebar refreshes (83/100)
69. Keep 1-click hero card height compact on 13-inch laptop screens (86/100)
70. Avoid stealing editor focus when background health refresh completes (85/100)

## Group 8: Documentation and Onboarding Polish (71-80)
71. Keep README quickstart under 3 steps from install to first local chat (86/100)
72. Document every npm script in CONTRIBUTING.md with 1-line purpose (84/100)
73. Document Modelfile export and offline setup script workflows in README (82/100)
74. Keep docs/common-errors.md synced with every recovery action in recovery.ts (85/100)
75. Add plain-English glossary of terms (GGUF, Q4_K_M, KV cache, VRAM, abliterated) (83/100)
76. Verify all internal relative Markdown links resolve to real files in check-docs (84/100)
77. Keep CHANGELOG grouped cleanly by version with concise user-facing bullets (85/100)
78. Document exact Node.js and VS Code minimum engine versions clearly (82/100)
79. Add troubleshooting note for macOS Gatekeeper / Ollama.app first launch (81/100)
80. Add troubleshooting note for Linux nvidia-smi missing in PATH (82/100)

## Group 9: Packaging and Distribution Quality (81-90)
81. Exclude docs/feature-ideas-*.md or large scratch files via .vscodeignore if needed (83/100)
82. Keep VSIX archive size under 500 KB for instant Marketplace downloads (86/100)
83. Verify compiled out/src/extension.js exists and exports activate cleanly (87/100)
84. Verify package.json commands all match registered vscode.commands IDs (88/100)
85. Verify package.json configuration keys all match getConfiguration() calls (87/100)
86. Ensure .vscodeignore excludes tests/ and test-cases/ from shipped VSIX (84/100)
87. Keep icon and sidebar SVG crisp at 16px, 24px, and 128px scales (82/100)
88. Verify MIT LICENSE copyright and year formatting in release check (80/100)
89. Keep publisher, repository, and version fields consistent across manifests (84/100)
90. Validate VSIX installs cleanly in a fresh VS Code profile without errors (86/100)

## Group 10: Long-Term Sustainability and Craft (91-100)
91. Keep test suite runtime under 500ms so contributors run it on every save (88/100)
92. Enforce zero flaky timers or network calls in unit tests (89/100)
93. Keep every core module focused on one single responsibility (87/100)
94. Avoid circular imports between src/core/ modules (88/100)
95. Test boundary values (0 bytes, 1 TB, empty catalog, 1 model) on all core helpers (87/100)
96. Use Node built-in node:test and node:assert/strict with zero test framework bloat (88/100)
97. Keep scripts/ runnable directly with node without a TypeScript build step (85/100)
98. Maintain 100% pass rate on npm run verify before every version bump (90/100)
99. Keep default 1-click sidebar uncluttered as new capabilities grow (90/100)
100. Document architectural invariants clearly in docs/architecture.md (85/100)
