# Round 3: 100 New Feature Ideas (Top 5 Shipped in v0.4)

All 100 ideas below are new and distinct from Rounds 1 and 2.
Scored out of 100 across: 1-click UX (20), local coding pain (20), zero tracking (20), low upkeep (20), GPU-free testability (20).

## Top 5 Selected and Implemented in v0.4

1. **Strict ollamaBaseUrl scheme and localhost privacy validator (97/100):** Rejects non-http/https schemes and warns if a non-loopback remote URL is configured so prompts do not leave localhost unexpectedly.
2. **VRAM vs RAM offload split calculator for /api/ps (95/100):** Turns raw size and size_vram into Full GPU, Hybrid (XX% GPU / YY% RAM), or CPU-only labels in the Memory drawer.
3. **Concurrent multi-GB pull lock (94/100):** Prevents starting two simultaneous model downloads that thrash disk and RAM, releasing cleanly on cancel or error.
4. **Pre-download hardware speed tier predictor (93/100):** Labels each fitting model as Fast GPU, Apple Unified GPU, Hybrid, or Slow CPU before download.
5. **Active-model external-deletion healer (92/100):** Detects when the active status-bar model was deleted outside VS Code and cleanly falls back to another ready managed model or clears it.

## Group 1: Endpoint Safety and Network Hygiene (1-10)
1. Strict ollamaBaseUrl scheme and localhost privacy validator (97/100) [Implemented]
2. IPv6 loopback (::1) normalization helper for Ollama base URLs (84/100)
3. Detect trailing /api suffix accidentally pasted into ollamaBaseUrl setting (83/100)
4. Warn if Ollama server returns unexpected non-JSON HTML (reverse proxy login page) (85/100)
5. Configurable request timeout for /api/version health ping (79/100)
6. Detect HTTP 401/403 from authenticated local proxies with plain guidance (80/100)
7. Validate custom Ollama port range (1-65535) before issuing fetch (78/100)
8. Detect self-signed HTTPS localhost certificate errors cleanly (76/100)
9. Show resolved loopback host in Setup Report without leaking LAN hostnames (82/100)
10. Warn when HTTP_PROXY env var intercepts 127.0.0.1 requests (84/100)

## Group 2: GPU Offload and Speed Transparency (11-20)
11. VRAM vs RAM offload split calculator for /api/ps (95/100) [Implemented]
12. Pre-download hardware speed tier predictor (93/100) [Implemented]
13. Warn when NVIDIA GPU is present on Linux but /api/ps reports 0% VRAM offload (86/100)
14. Display Apple Silicon unified memory bandwidth tier note (base vs Pro vs Max) (78/100)
15. Estimate prompt prefill time for 30K tokens on CPU vs GPU (81/100)
16. Show memory pressure bar (used vs usable) inside Diagnostics drawer (82/100)
17. Highlight when Q4_K_M fits fully in VRAM vs partial RAM spill (83/100)
18. Show warning when Intel integrated GPU shares system RAM under 16 GB (80/100)
19. Track last observed tokens/sec from /api/chat eval_count/eval_duration (85/100)
20. Show cold-start vs warm-response note on CPU-only machines (79/100)

## Group 3: Download Concurrency and Integrity (21-30)
21. Concurrent multi-GB pull lock (94/100) [Implemented]
22. Queue a second model pull behind the active pull with clear position badge (76/100)
23. Detect stalled download stream (0 bytes progress for 60s) with gentle retry hint (84/100)
24. Show exact bytes downloaded vs total bytes (e.g. 2.4 / 5.6 GB) in progress label (83/100)
25. Preserve last pull error message across webview re-renders until dismissed (81/100)
26. Detect partial manifest pull failure separately from blob pull failure (79/100)
27. Cleanly abort in-flight /api/chat check if user clicks Cancel (82/100)
28. Prevent duplicate /api/create clicks while context copy is building (83/100)
29. Show elapsed download time once pull finishes (77/100)
30. Offer "Copy curl fallback" when Ollama rejects Hugging Face CDN redirect (80/100)

## Group 4: Active Model Lifecycle and State Recovery (31-40)
31. Active-model external-deletion healer (92/100) [Implemented]
32. Sync status bar tooltip with active model's configured num_ctx (83/100)
33. Show "(Unloaded)" vs "(Loaded)" indicator in status bar tooltip (82/100)
34. Quick-switch MRU (most recently used) ordering in Switch Active Model picker (80/100)
35. Remember last check timestamp per model in globalState (78/100)
36. Detect corrupted globalState array and reset safely without throwing (84/100)
37. Prompt to switch active model when user removes the currently active model (81/100)
38. Allow pinning a favorite model in More models drawer (74/100)
39. Show badge if active model uses a different context size than current setting (80/100)
40. Command to clear active model selection cleanly (72/100)

## Group 5: Tool-Call Diagnostics Depth (41-50)
41. Detect when model returns tool arguments as a JSON string vs object (82/100)
42. Verify tool call returns no hallucinated extra required keys (79/100)
43. Test multi-argument tool call (replace_in_file with path, old, new) in deep check (84/100)
44. Detect empty assistant response with done_reason=length (num_predict hit) (85/100)
45. Report exact prompt_eval_count and eval_count from check response (81/100)
46. Detect XML-style <tool_call> text leak when Ollama fails to parse tool calls (86/100)
47. Show plain-English fix when model returns HTTP 400 "does not support tools" (84/100)
48. Allow canceling a slow CPU check mid-flight from Diagnostics (82/100)
49. Record check pass/fail history (last 5 checks) in memory for Setup Report (77/100)
50. Warn if model advertises thinking but fast mode is off on CPU-only hardware (83/100)

## Group 6: Windows and Linux Hardware Edge Cases (51-60)
51. Parse Windows WMI 32-bit AdapterRAM overflow (>4 GB cap) safely without under-reporting (87/100)
52. Parse multi-line nvidia-smi output and pick the largest VRAM GPU (85/100)
53. Detect Linux /sys/class/drm AMD VRAM size without requiring rocm-smi (84/100)
54. Detect macOS iogpu.wired_limit_mb via sysctl for exact Apple Silicon usable limit (86/100)
55. Fallback gracefully when fs.statfsSync throws on restricted container mounts (83/100)
56. Detect WSL2 memory cap from /proc/meminfo vs Windows host RAM (82/100)
57. Detect ARM64 Linux (e.g. Raspberry Pi / Grace) and label CPU mode clearly (78/100)
58. Handle Windows drive letter paths when measuring free disk for OLLAMA_MODELS (81/100)
59. Detect low /tmp free space separately on Linux (75/100)
60. Cache hardware detection for 30s to avoid spawning nvidia-smi on rapid refreshes (83/100)

## Group 7: Settings and Configuration Ergonomics (61-70)
61. Validate defaultContextTokens setting against supported values with safe fallback (82/100)
62. One-click "Open Extension Settings" button inside Advanced drawer (80/100)
63. Show whether a setting is overridden at Workspace vs User level (75/100)
64. Add setting for default warm-up keep_alive duration (5m, 10m, 30m) (79/100)
65. Add setting to auto-run tool check after 1-click install (default true) (80/100)
66. Add setting to hide non-abliterated baseline models in More models (77/100)
67. Show active ollamaBaseUrl in Diagnostics when customized from default (81/100)
68. Reset all Advanced overrides button in one click (78/100)
69. Warn when workspace setting overrides ollamaBaseUrl to a remote host (84/100)
70. Document every setting with examples in docs/settings.md (76/100)

## Group 8: Error Message Clarity (71-80)
71. Strip raw Go stack traces from Ollama HTTP 500 errors for cleaner UI display (84/100)
72. Map ECONNREFUSED vs ETIMEDOUT vs ENOTFOUND to distinct plain-English messages (86/100)
73. Link directly to the matching section of docs/common-errors.md from recovery hints (82/100)
74. Detect Ollama "model requires more system memory" error and extract needed GB (87/100)
75. Detect "manifest unknown" error and suggest checking model tag or HF availability (83/100)
76. Detect "context deadline exceeded" during pull and suggest Retry (81/100)
77. Show copyable error detail button on check failures (79/100)
78. Summarize multiple model audit warnings into a single count badge on Diagnostics summary (80/100)
79. Distinguish "Ollama not installed" vs "Ollama installed but not started" (84/100)
80. Show clear message when catalog directory is empty or unreadable (82/100)

## Group 9: Offline and Air-Gapped Use (81-90)
81. Detect completely offline mode and skip external link prompts gracefully (79/100)
82. Allow importing a local already-pulled Ollama model into the active switcher offline (81/100)
83. Provide offline Modelfile text copy for air-gapped GGUF setups (80/100)
84. Clearly mark bundled catalog date in Diagnostics for offline users (77/100)
85. Ensure zero network calls occur during extension activation until sidebar opens (88/100)
86. Allow running hardware fit simulator completely offline without Ollama installed (86/100)
87. Export offline diagnostic bundle as plain Markdown (80/100)
88. Support local file:// GGUF path notes in docs for air-gapped teams (74/100)
89. Avoid failing activation if globalState is read-only (82/100)
90. Verify extension activates cleanly with no workspace folder open (85/100)

## Group 10: Core Pure-Function Craft (91-100)
91. Freeze exported constant arrays and objects in src/core/ (80/100)
92. Add deterministic GB/GiB formatting helper avoiding -0.0 GB edge case (82/100)
93. Handle NaN/Infinity inputs defensively in all src/core/ math helpers (85/100)
94. Ensure pickModels never mutates the caller's models array (86/100)
95. Ensure normalizeMachine never mutates the caller's RawSystemInfo object (85/100)
96. Add explicit TypeScript return types on all exported core functions (81/100)
97. Zero console.log calls left in production src/ files (84/100)
98. Zero synchronous execFileSync calls inside src/ extension runtime (86/100)
99. Keep compiled out/src/ total size under 300 KB (80/100)
100. Document core module dependency graph in docs/architecture.md (78/100)
