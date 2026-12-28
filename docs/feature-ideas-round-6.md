# Round 6: 100 New Feature Ideas (Top 5 Shipped in v0.5)

All 100 ideas below are new and distinct from Rounds 1 through 5.
Scored out of 100 across: 1-click UX (20), local coding pain (20), zero tracking (20), low upkeep (20), GPU-free testability (20).

## Top 5 Selected and Implemented in v0.5

1. **Reproducible Modelfile generator (96/100):** Pure `buildModelfile(model, options)` generates a clean Ollama `Modelfile` with `FROM`, `PARAMETER num_ctx`, `temperature`, `repeat_penalty`, optional coding `SYSTEM` prompt, and optional patched `TEMPLATE`. Wired to Advanced drawer and Command Palette.
2. **Token-efficient coding system prompt presets (95/100):** Pure `SYSTEM_PROMPT_PRESETS` and `getSystemPromptPreset(id)` supply concise local coding prompts (`concise-coder`, `strict-diff`, `test-driven`, `explain-and-fix`) with token counts so 4B-9B models keep more context for code.
3. **Hardware-aware runtime parameter and keep-alive tuner (94/100):** Pure `recommendRuntimeParams(machine, model, mode)` computes smart `keep_alive` duration, `num_ctx`, `num_batch`, and `temperature` based on machine memory and mode.
4. **Tool-call response analyzer and latency grader (93/100):** Pure `gradeToolCallResult(result)` grades post-install tool-call check latency, validates JSON argument shape, flags text-only fallback, and gives concrete tuning tips.
5. **Context window headroom calculator (92/100):** Pure `computeContextHeadroom(...)` breaks down used vs remaining tokens across system prompt, open files, and chat history with `healthy`, `tight`, and `overflow` statuses.

## Group 1: Modelfile and Custom Model Authoring (1-10)
1. Reproducible Modelfile generator with FROM, num_ctx, temperature, and patched TEMPLATE (96/100) [Implemented]
2. Export Modelfile directly to workspace .ollama/Modelfile on user request (85/100)
3. Diff two Modelfiles side by side to inspect template or parameter changes (83/100)
4. Validate Modelfile syntax locally before invoking ollama create (84/100)
5. Include model license header comment in generated Modelfiles (80/100)
6. Support optional stop-token list override in Modelfile builder (81/100)
7. Add reproducible SHA-256 provenance comment inside generated Modelfile (82/100)
8. Allow toggling mirostat sampling parameters in Advanced Modelfile export (75/100)
9. Support custom num_predict cap in Modelfile builder for snappy edits (79/100)
10. One-click copy ollama create -f Modelfile CLI snippet (84/100)

## Group 2: Coding System Prompts and Prompt Hygiene (11-20)
11. Token-efficient coding system prompt presets with token counts (95/100) [Implemented]
12. Prompt token overhead badge comparing verbose vs concise system prompts (84/100)
13. Strict unified-diff output preset for clean code review patches (86/100)
14. Test-first coding preset instructing the model to write unit tests before fixes (85/100)
15. Read-only code audit preset for safe repository inspection (82/100)
16. Refactor-only preset that forbids behavior changes or new dependencies (81/100)
17. Commit-message generator preset tuned for small 4B models (78/100)
18. Language-agnostic docstring and type-annotation helper preset (77/100)
19. Strip accidental trailing whitespace and duplicate blank lines from custom prompts (79/100)
20. Warn when a custom system prompt exceeds 10% of the active context window (83/100)

## Group 3: Runtime Parameter and Keep-Alive Tuning (21-30)
21. Hardware-aware runtime parameter and keep-alive tuner (94/100) [Implemented]
22. Auto-shorten keep_alive to 2m on 8GB laptops to avoid OS swap pressure (87/100)
23. Suggest 30m keep_alive on 32GB+ workstations for instant follow-up turns (84/100)
24. Recommend temperature 0.1-0.2 for deterministic tool-calling edits (86/100)
25. Recommend lower num_batch on CPU-only laptops to keep UI responsive (85/100)
26. Detect repeat_penalty drift and suggest safe coding range 1.05-1.15 (81/100)
27. Provide Coding vs Brainstorm parameter profiles in pure core helper (83/100)
28. Show exact JSON payload preview of Ollama options sent during check (80/100)
29. Allow setting keep_alive="0" button to unload immediately after one-shot test (84/100)
30. Estimate KV cache memory delta when switching between 8K, 16K, and 32K (86/100)

## Group 4: Tool-Call Verification and Latency Diagnostics (31-40)
31. Tool-call response analyzer and latency grader (93/100) [Implemented]
32. Detect when model prints raw JSON in content instead of structured tool_calls (89/100)
33. Verify required tool argument keys and types during post-install check (87/100)
34. Measure time-to-first-token vs total generation duration in check output (85/100)
35. Detect empty assistant response with done_reason=length and suggest raising num_predict (84/100)
36. Multi-tool schema probe testing selection among 2 tools in Diagnostics (83/100)
37. Track last 5 local check latencies in memory for quick regression spotting (80/100)
38. Flag when thinking tokens consume over 80% of a tool-call response (86/100)
39. Report exact Ollama eval_count and eval_duration tokens/sec when returned (88/100)
40. Suggest Fast coding mode automatically whenever a tool check exceeds 15 seconds (87/100)

## Group 5: Context Window Budgeting and Compaction Guidance (41-50)
41. Context window headroom calculator with healthy, tight, and overflow states (92/100) [Implemented]
42. Estimate token cost of open editor tabs combined vs active model context (84/100)
43. Highlight when a single pasted stack trace will exhaust 8K context (82/100)
44. Compute safe max file lines that fit inside 50% of active context (83/100)
45. Show reserved output token buffer separately from prompt token budget (81/100)
46. Suggest switching to 32K alias when headroom drops below 20% (84/100)
47. Estimate JSON or lockfile token blowup factor vs plain TypeScript code (80/100)
48. Warn if workspace contains huge minified bundles likely to bloat context (82/100)
49. Show visual ASCII or percent bar for context budget in Diagnostics drawer (79/100)
50. Recommend chunking strategy when a file exceeds remaining context headroom (81/100)

## Group 6: Chat Template Inspection and Safety (51-60)
51. Detect missing tool-call block in custom Ollama model templates (86/100)
52. Show concise 1-line summary of what template-fix patched in Diagnostics (85/100)
53. Preserve original template hash in memory before applying auto-patch (82/100)
54. Detect unclosed Jinja braces or malformed control tags before create (84/100)
55. Support dry-run template patch preview without writing a model copy (83/100)
56. Identify known Qwen3, Llama3, and Mistral template families automatically (84/100)
57. Flag templates that silently drop tool role messages (85/100)
58. Export patched template to clipboard for upstream Ollama issue reports (79/100)
59. Verify patched template keeps system role ordering intact on multi-turn chats (85/100)
60. Unit test suite with real-world broken Jinja snippets from Ollama models (86/100)

## Group 7: Local Streaming and Responsiveness Polish (61-70)
61. Debounce rapid NDJSON pull progress updates so webview never janks (84/100)
62. Cap in-memory pull status log lines to prevent long-session memory growth (83/100)
63. Show verifying digest phase distinctly from downloading layer phase (85/100)
64. Surface stalled pull warning if zero bytes arrive for 45 seconds (86/100)
65. Gracefully cancel in-flight fetch via AbortController on panel dispose (87/100)
66. Preserve last known hardware snapshot during transient Ollama restarts (83/100)
67. Avoid redundant /api/tags calls when refresh triggers twice within 1 second (82/100)
68. Report human-friendly layer count (e.g. layer 3 of 5) during multi-blob pulls (81/100)
69. Show exact MB/s moving average smoothed over last 5 progress ticks (83/100)
70. Keep Cancel button accessible during digest verification and model creation (82/100)

## Group 8: VS Code Settings and Workspace Ergonomics (71-80)
71. Command to open abliteratedModels settings directly filtered in VS Code UI (83/100)
72. Validate defaultContextTokens setting against supported tiers on load (84/100)
73. Display active setting overrides clearly inside Advanced drawer (81/100)
74. Support workspace-level preferred model hint via .vscode/settings.json (82/100)
75. Show status bar tooltip with active model context size and loaded status (84/100)
76. Add keybinding-ready command IDs for copy Modelfile and copy setup script (82/100)
77. Respect VS Code reduced-motion preference by disabling pulse animations (83/100)
78. Cleanly dispose status bar and event listeners on extension deactivate (85/100)
79. Detect when user edits ollamaBaseUrl and re-validate immediately (84/100)
80. Keep all contributed commands prefixed consistently with Abliterated Models (81/100)

## Group 9: Local Benchmarking and Honesty (81-90)
81. Optional 1-click 32-token warm speed probe inside Diagnostics drawer (84/100)
82. Distinguish cold-load latency from warm inference tokens/sec clearly (86/100)
83. Never extrapolate fake benchmark scores without measuring on the machine (88/100)
84. Display prompt eval tokens/sec alongside generation tokens/sec (83/100)
85. Label CPU fallback runs clearly so users know why speed is lower (85/100)
86. Show RAM delta before and after warm-up using /api/ps snapshot (82/100)
87. Store zero benchmark history on disk to keep extension stateless and lean (81/100)
88. Allow copying 1-line speed summary for hardware comparison threads (79/100)
89. Warn if another heavy model is loaded during a local speed check (84/100)
90. Abort speed probe cleanly after 30s timeout on very slow hardware (83/100)

## Group 10: Pure Core Architecture Discipline (91-100)
91. Keep every new core helper pure, deterministic, and side-effect free (89/100)
92. Accept explicit timestamps or durations as parameters instead of Date.now() (87/100)
93. Return discriminated union results instead of throwing for expected edge cases (86/100)
94. Export explicit TypeScript interfaces for every core module input and output (85/100)
95. Guard every division against zero or NaN inputs in math helpers (88/100)
96. Clamp negative byte counts and token counts safely to zero (87/100)
97. Freeze static preset arrays with readonly types to prevent mutation bugs (84/100)
98. Zero regular-expression backtracking risks on untrusted Ollama strings (86/100)
99. Keep all string formatting locale-independent for deterministic unit tests (85/100)
100. Maintain strict TypeScript compilation with zero any casts in new core files (89/100)
