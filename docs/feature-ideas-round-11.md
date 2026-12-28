# Round 11: 100 New Feature Ideas (Top 5 Shipped in v0.6)

All 100 ideas below are new and distinct from Rounds 1 through 10.
Scored out of 100 across: 1-click UX (20), local coding pain (20), zero tracking (20), low upkeep (20), GPU-free testability (20).

## Top 5 Selected and Implemented in v0.6

1. **Coding task-to-model router (96/100):** Pure `routeCodingTask(taskKind, installedModels, catalogModels)` recommends the best installed local model for quick-edit, refactor, test-gen, explain, or commit-msg.
2. **Multi-file context packer and priority budgeter (95/100):** Pure `packFilesIntoBudget(files, maxPromptTokens)` packs active and related workspace files into a model's safe prompt budget with exact included/dropped counts and remaining tokens.
3. **Model capability matrix and feature badges (94/100):** Pure `deriveModelCapabilities(model)` computes deterministic badges (tool-calling, long-context-32k, abliterated, verified-pilot, compact-under-6gb, high-capacity) for filtering and drawers.
4. **Ollama model alias and namespace planner (93/100):** Pure `planAliasMigration(installedNames, catalogModels)` identifies legacy or non-standard alias names and generates zero-redownload ollama cp/rm rename steps.
5. **Multi-model side-by-side benchmark table formatter (92/100):** Pure `formatBenchmarkComparison(entries)` builds a clean Markdown comparison table ranking local models by tok/s, TTFT, tool-call pass rate, and RAM used.

## Group 1: Task-Aware Local Model Routing (1-10)
1. Coding task-to-model router for quick-edit, refactor, test-gen, explain, and commit-msg (96/100) [Implemented]
2. Prefer smaller fast models for commit-msg and quick-edit tasks (88/100)
3. Prefer larger tool-verified models for multi-file refactor and test-gen (89/100)
4. Fall back gracefully when only one local model is installed (90/100)
5. Explain the routing choice in one plain sentence (86/100)
6. Ignore unverified chat-only models when routing tool-heavy tasks (87/100)
7. Match installed model aliases back to catalog metadata accurately (86/100)
8. Support routing across user-installed non-catalog Ollama models (84/100)
9. Add Command Palette action to recommend best installed model for a task (85/100)
10. Test router with 0, 1, and 4 installed models across all 5 task kinds (88/100)

## Group 2: Workspace Multi-File Context Packing (11-20)
11. Multi-file context packer and priority budgeter (95/100) [Implemented]
12. Always prioritize the currently open active editor file first (90/100)
13. Reserve system prompt and reply headroom before packing files (89/100)
14. Estimate token count per file using language-aware chars-per-token ratio (86/100)
15. Report exact list of included files and dropped files with reasons (88/100)
16. Warn when even the single active file exceeds safe prompt budget (89/100)
17. Support explicit priority weights (active, imported, test, reference) (85/100)
18. Calculate exact unused token headroom remaining after packing (84/100)
19. Handle empty files and zero-budget edge cases without crashing (87/100)
20. Keep packer 100% pure on file metadata with zero disk I/O (88/100)

## Group 3: Model Capability Badges and Discovery (21-30)
21. Model capability matrix and feature badges (94/100) [Implemented]
22. Tag models under 6GB download as compact-under-6gb (86/100)
23. Tag models with 32768+ recommendedContext as long-context-32k (87/100)
24. Tag models with passed/pilot-passed testResult as verified-coding (88/100)
25. Tag models with supportsTools=true as tool-calling (89/100)
26. Tag models with parametersB >= 20 as high-capacity (84/100)
27. Tag abliterated=true models explicitly as abliterated (87/100)
28. Render concise capability pills inside collapsed More models cards (84/100)
29. Support filtering catalog models by required capability tag (85/100)
30. Verify every catalog model gets at least two deterministic badges (86/100)

## Group 4: Alias Hygiene and Zero-Redownload Renames (31-40)
31. Ollama model alias and namespace planner (93/100) [Implemented]
32. Detect when installed alias matches catalog base tag without context suffix (87/100)
33. Propose canonical -32k / -16k / -8k alias names cleanly (86/100)
34. Generate ollama cp <old> <new> && ollama rm <old> migration steps (88/100)
35. Skip models that already match canonical catalog contextAlias (89/100)
36. Detect duplicate aliases pointing to the same digest (85/100)
37. Never propose overwriting an already-existing target alias (90/100)
38. Report zero-action message cleanly when all aliases are tidy (86/100)
39. Keep planner read-only until user explicitly copies or runs steps (89/100)
40. Test alias planner with messy legacy tags and tag suffixes (:latest) (87/100)

## Group 5: Side-by-Side Local Benchmark Comparison (41-50)
41. Multi-model side-by-side benchmark table formatter (92/100) [Implemented]
42. Sort comparison table by generation tok/s descending by default (86/100)
43. Support sorting by TTFT ascending or memory footprint ascending (84/100)
44. Mark the fastest verified coding model in the table clearly (85/100)
45. Format memory in GB and latency in ms consistently (86/100)
46. Handle missing optional fields with N/A cleanly (87/100)
47. Produce pure Markdown with zero emojis and zero em dashes (90/100)
48. Include tool-call pass status column alongside speed metrics (88/100)
49. Handle empty or single-entry benchmark lists gracefully (86/100)
50. Verify table column alignment and escaping in automated tests (85/100)

## Group 6: Multi-Model Slot Planning (51-60)
51. Calculate whether a fast 4B + smart 14B pair fits on disk together (84/100)
52. Recommend a two-model kit (fast + deep) for 24GB+ workstations (85/100)
53. Warn when installing a second model leaves under 5GB free disk (87/100)
54. Estimate total combined disk usage for any selected subset of models (84/100)
55. Show quick-switch shortcut hint in status bar tooltip (83/100)
56. Remember last active model per VS Code workspace when user switches (82/100)
57. Display active model context size in status bar tooltip (84/100)
58. Allow pinning one favorite fallback model in Advanced drawer (80/100)
59. Show installed-vs-catalog count badge on More models drawer summary (83/100)
60. Keep switching active model instant without reloading webview HTML (82/100)

## Group 7: Language and Framework Context Hints (61-70)
61. Adjust chars-per-token heuristic for TypeScript, Python, JSON, and Markdown (84/100)
62. Detect monorepo root size and warn against pasting lockfiles into chat (85/100)
63. Flag minified JS or large SVG files as token-budget traps (86/100)
64. Suggest excluding node_modules and dist when counting workspace tokens (87/100)
65. Show token count estimate for current selection if text is selected (82/100)
66. Recommend strict-diff system prompt preset for large TypeScript repos (83/100)
67. Recommend concise-coder preset for quick single-file scripts (82/100)
68. Warn when pasting stack traces over 200 lines into an 8K context model (83/100)
69. Keep all workspace file heuristics strictly local in memory (90/100)
70. Add unit tests for JSON vs prose token density differences (84/100)

## Group 8: Model Family and Architecture Awareness (71-80)
71. Group More models optionally by model family (Qwen3.5, Heretic, etc.) (81/100)
72. Explain dense vs MoE memory behavior in one plain sentence (83/100)
73. Flag models that require Ollama >= 0.6.x for architecture support (85/100)
74. Show parameter count and quantization consistently across all cards (84/100)
75. Highlight which catalog models share the same Hugging Face family (80/100)
76. Note when a newer revision of an installed model family is in catalog (84/100)
77. Keep family labels normalized in lowercase/titlecase consistently (82/100)
78. Audit that every catalog model declares a non-empty family field (86/100)
79. Surface family count in catalog summary CLI (81/100)
80. Test family grouping with mixed catalog entries (82/100)

## Group 9: CLI and Script Interoperability (81-90)
81. Support --json output across catalog audit and matrix scripts (85/100)
82. Keep all scripts in scripts/ runnable via npm run with zero setup (87/100)
83. Print exit code 0 on clean checks and 1 on actionable failures (88/100)
84. Reuse pure src/core/ compiled modules from Node CLI scripts (86/100)
85. Provide copyable ollama run command with exact active alias (85/100)
86. Provide copyable curl /api/tags health check for terminal debugging (84/100)
87. Include active model name in terminal copy snippets automatically (83/100)
88. Ensure Windows PowerShell commands avoid single-quote escaping bugs (86/100)
89. Test CLI script outputs in automated test suite (87/100)
90. Document all npm scripts clearly in README (83/100)

## Group 10: Zero-Clutter Workflow Integration (91-100)
91. Keep default sidebar height compact so 1-Click button is above the fold (91/100)
92. Place all workflow tools inside collapsed Advanced or Diagnostics drawers (90/100)
93. Expose power-user tools cleanly via Command Palette commands (89/100)
94. Use plain English labels with zero jargon on primary buttons (88/100)
95. Preserve collapsed/expanded drawer state across sidebar refreshes (84/100)
96. Show subtle toast confirmation after copying any snippet to clipboard (85/100)
97. Avoid modal popups except for destructive model deletion (88/100)
98. Keep sidebar refresh latency under 100ms when Ollama responds fast (85/100)
99. Ensure full keyboard Tab navigation across every drawer and button (87/100)
100. Verify high-contrast VS Code theme legibility on all new drawer rows (86/100)
