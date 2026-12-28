# Round 9: 100 New Feature Ideas (Top 5 Shipped in v0.6)

All 100 ideas below are new and distinct from Rounds 1 through 8.
Scored out of 100 across: 1-click UX (20), local coding pain (20), zero tracking (20), low upkeep (20), GPU-free testability (20).

## Top 5 Selected and Implemented in v0.6

1. **KV-cache quantization memory estimator (97/100):** Pure `estimateKvCacheBytes(parametersB, contextTokens, kvType)` computes KV-cache RAM/VRAM across f16, q8_0, and q4_0 and shows how much memory OLLAMA_KV_CACHE_TYPE saves at 32K context.
2. **Ollama environment variable generator (95/100):** Pure `buildOllamaEnvConfig(machine, options)` generates copy-ready OLLAMA_FLASH_ATTENTION, OLLAMA_KV_CACHE_TYPE, OLLAMA_NUM_PARALLEL, and OLLAMA_MAX_LOADED_MODELS snippets for bash, PowerShell, launchctl, and systemd.
3. **Token throughput and latency benchmarker (94/100):** Pure `summarizeBenchmarkRun(samples)` computes prompt-eval tok/s, generation tok/s, TTFT ms, p50/p95 latency, and a plain-English coding responsiveness grade from Ollama timing metrics.
4. **Laptop battery and thermal profile advisor (93/100):** Pure `recommendPowerProfile(machine, mode)` tunes num_thread, num_ctx, keep_alive, and think for plugged-in, battery-saver, and quiet-fan modes.
5. **Context-to-latency prefill predictor (92/100):** Pure `estimatePrefillLatency(model, machine, promptTokens)` predicts prompt prefill wait seconds at 4K, 8K, 16K, and 32K so users know how long large pastes take.

## Group 1: KV-Cache Memory Math (1-10)
1. KV-cache quantization memory estimator for f16, q8_0, and q4_0 (97/100) [Implemented]
2. Explain when OLLAMA_KV_CACHE_TYPE=q8_0 rescues a 32K context fit (88/100)
3. Warn when q4_0 KV-cache risks subtle long-context recall loss (85/100)
4. Compute KV-cache savings in GB between f16 and q8_0 at 32K (86/100)
5. Show KV-cache share of total model memory in Diagnostics drawer (84/100)
6. Recommend enabling OLLAMA_FLASH_ATTENTION alongside quantized KV-cache (87/100)
7. Calculate max context tokens that fit in remaining free VRAM (85/100)
8. Compare KV-cache growth curve across 4K, 8K, 16K, and 32K (83/100)
9. Support grouped-query attention ratio overrides in KV-cache math (81/100)
10. Add unit tests proving q4_0 < q8_0 < f16 KV-cache monotonicity (86/100)

## Group 2: Ollama Daemon Environment Tuning (11-20)
11. Ollama environment variable generator for bash, PowerShell, launchctl, and systemd (95/100) [Implemented]
12. Generate macOS launchctl setenv commands for Ollama GUI app users (88/100)
13. Generate Linux systemd drop-in override snippet for ollama.service (87/100)
14. Generate Windows PowerShell [Environment]::SetEnvironmentVariable lines (86/100)
15. Cap OLLAMA_NUM_PARALLEL to 1 on 8GB and 16GB laptops to save RAM (89/100)
16. Set OLLAMA_MAX_LOADED_MODELS to 1 on tight-memory machines (87/100)
17. Add Command Palette action to copy tuned Ollama env snippet (86/100)
18. Include reminder to restart Ollama after changing env variables (85/100)
19. Support custom OLLAMA_MODELS storage directory in env generator (82/100)
20. Keep env snippet free of shell injection by strict value allowlists (88/100)

## Group 3: Local Throughput Benchmarking (21-30)
21. Token throughput and latency benchmarker from Ollama timing fields (94/100) [Implemented]
22. Compute prompt-eval tokens per second from nanoseconds safely (87/100)
23. Compute generation tokens per second and guard divide-by-zero (88/100)
24. Report time-to-first-token (TTFT) in milliseconds for interactive feel (86/100)
25. Compute p50 and p95 generation latency across repeated benchmark runs (85/100)
26. Grade responsiveness as instant, smooth, usable, or sluggish (86/100)
27. Detect cold-start load_duration spike vs warm-cache response time (84/100)
28. Show concise one-line benchmark summary inside Diagnostics drawer (83/100)
29. Include optional latest benchmark summary in Copy Setup Report (82/100)
30. Support zero-network fake-Ollama timing tests in automated suite (87/100)

## Group 4: Battery, Thermal, and Fan Ergonomics (31-40)
31. Laptop battery and thermal profile advisor (plugged-in, battery-saver, quiet-fan) (93/100) [Implemented]
32. Lower keep_alive to 2m in battery-saver mode so GPU sleeps faster (87/100)
33. Cap CPU thread count to half logical cores in quiet-fan mode (86/100)
34. Prefer think=false in battery-saver mode to cut wasted reasoning tokens (88/100)
35. Suggest 8K or 16K context on battery to reduce memory bandwidth heat (84/100)
36. Explain why idle loaded models still pin unified memory on laptops (85/100)
37. Surface power profile selector inside collapsed Advanced drawer (82/100)
38. Keep plugged-in profile as default so 1-click setup stays fast (89/100)
39. Warn when CPU-only inference on 14B+ models causes heavy thermal throttling (83/100)
40. Test all three power profiles across Mac, Windows, and Linux fixtures (85/100)

## Group 5: Prefill Latency and Prompt Scaling (41-50)
41. Context-to-latency prefill predictor across 4K, 8K, 16K, and 32K (92/100) [Implemented]
42. Distinguish GPU prefill speed from CPU-only prefill speed tiers (86/100)
43. Warn when a 24K+ prompt on CPU will take over 60 seconds to prefill (87/100)
44. Show estimated prefill wait time beside context headroom indicator (84/100)
45. Suggest trimming context when predicted prefill exceeds 30 seconds (85/100)
46. Model quadratic attention slowdown penalty above 16K on CPU (82/100)
47. Format prefill wait cleanly as <1s, 4s, or ~1m 20s (83/100)
48. Compare prefill latency of two candidate models side by side (81/100)
49. Keep prefill predictor deterministic with zero runtime probes (86/100)
50. Document prefill math assumptions in pure core module comments (80/100)

## Group 6: Warm-Cache and Keep-Alive Analytics (51-60)
51. Track model load_duration vs eval_duration ratio to spot frequent reloads (83/100)
52. Recommend raising keep_alive from 5m to 15m when user reloads often (82/100)
53. Calculate exact RAM freed if user runs unload immediately (84/100)
54. Show countdown until Ollama auto-unloads active model from /api/ps expires_at (86/100)
55. Parse RFC3339 expires_at timestamps safely with timezone fallback (84/100)
56. Detect when Ollama unloaded a model mid-session due to inactivity (82/100)
57. Offer single-click Re-warm button only when active model is unloaded (83/100)
58. Warn when two large models are both pinned with keep_alive=-1 (85/100)
59. Summarize total idle pinned VRAM across all loaded models (83/100)
60. Add unit tests for expires_at remaining-minutes formatting (84/100)

## Group 7: Memory Bandwidth and Hardware Class Insights (61-70)
61. Estimate theoretical tok/s ceiling from typical GPU memory bandwidth (82/100)
62. Flag when integrated Intel/AMD iGPU shares system DDR bandwidth (83/100)
63. Differentiate Apple Silicon unified memory bandwidth tiers in notes (81/100)
64. Explain why smaller Q4_K_M models feel twice as snappy for autocomplete (84/100)
65. Show effective parameter-to-memory ratio for each catalog entry (80/100)
66. Highlight models that stay 100% GPU-resident with zero CPU spill (86/100)
67. Detect partial offload penalty when even 10% spills to system RAM (85/100)
68. Surface offload percentage tip inside Diagnostics drawer (83/100)
69. Warn when virtual machine RAM ballooning shrinks available memory (79/100)
70. Keep hardware bandwidth lookup table compact and easily editable (81/100)

## Group 8: Streaming and Responsiveness Guardrails (71-80)
71. Detect stalled Ollama streams when no chunk arrives for 45 seconds (85/100)
72. Compute streaming inter-token jitter for stability diagnostics (80/100)
73. Allow cancelling an in-flight benchmark cleanly with AbortController (86/100)
74. Cap benchmark prompt size to 64 tokens so test finishes in seconds (87/100)
75. Prevent running benchmark while a multi-GB pull is in progress (86/100)
76. Show live elapsed seconds counter during tool-call check (84/100)
77. Log benchmark pass/fail summary to VS Code OutputChannel (82/100)
78. Auto-skip heavy 32K prefill test on CPU-only 8GB machines (85/100)
79. Provide reproducible fixed seed=42 option for benchmark runs (83/100)
80. Verify benchmark request never sends workspace source code (90/100)

## Group 9: Ollama Server Configuration Inspection (81-90)
81. Check if Ollama is bound to 0.0.0.0 and warn about LAN exposure (87/100)
82. Detect non-default Ollama port and echo it in CLI copy snippets (85/100)
83. Parse Ollama /api/show modelfile parameters to verify num_ctx stuck (88/100)
84. Flag when configured alias num_ctx differs from user default setting (85/100)
85. Verify num_gpu is not accidentally forced to 0 on GPU machines (84/100)
86. Detect stale OLLAMA_HOST environment mismatch with VS Code setting (83/100)
87. Show active Ollama base URL cleanly in Diagnostics drawer (84/100)
88. Verify /api/version responds within 1500ms health timeout (85/100)
89. Report exact Ollama build version in Copy Setup Report header (86/100)
90. Add fake-Ollama test for /api/show parameter verification (85/100)

## Group 10: Pure Core Telemetry-Free Metrics (91-100)
91. Store optional last-3 local benchmark results in memory only (no disk bloat) (82/100)
92. Compute delta between current and previous local benchmark tok/s (81/100)
93. Format benchmark numbers with fixed 1-decimal locale-safe rounding (84/100)
94. Export benchmark summary as plain Markdown table for personal notes (83/100)
95. Ensure zero external network calls during any benchmark calculation (91/100)
96. Validate benchmark sample inputs against NaN, negative, or zero durations (88/100)
97. Keep all KV-cache and prefill math unit-testable in under 5ms (87/100)
98. Document recommended Ollama env defaults in docs/common-errors.md (82/100)
99. Add keyboard-accessible copy button for tuned env snippet in Advanced drawer (84/100)
100. Keep top 1-click hero card completely untouched by benchmark controls (92/100)
