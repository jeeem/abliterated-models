# Round 7: 100 New Feature Ideas (Top 5 Shipped in v0.5)

All 100 ideas below are new and distinct from Rounds 1 through 6.
Scored out of 100 across: 1-click UX (20), local coding pain (20), zero tracking (20), low upkeep (20), GPU-free testability (20).

## Top 5 Selected and Implemented in v0.5

1. **OS-aware Ollama daemon start command resolver (96/100):** Pure `getOllamaStartGuide(os)` returns exact start commands, service commands, and default log paths for macOS, Linux, and Windows when Ollama is not running.
2. **Offline model digest and drift comparator (95/100):** Pure `detectInstalledDrift(installedTags, catalogModels)` compares local Ollama tags, quantization levels, and parameter sizes against catalog expectations with zero network calls.
3. **Disk cleanup savings planner (94/100):** Pure `buildCleanupPlan(installedTags, activeModel, catalogModels, targetFreeBytes)` ranks removable non-active models (largest unused first, protecting the active model) to free enough disk for a target model.
4. **Pull failure classifier and backoff planner (93/100):** Pure `classifyPullFailure(errorMessage, attempt)` categorizes pull failures (`disk-full`, `network-drop`, `manifest-missing`, `rate-limited`, `daemon-stopped`, `unknown`), flags whether retry is safe, and computes bounded backoff.
5. **Strict Ollama tag sanitizer and parser (92/100):** Pure `sanitizeOllamaTag(raw)` and `parseOllamaTag(tag)` validate `repo:tag` and `hf.co/user/repo:quant` strings and reject shell metacharacters, path traversal, and control chars.

## Group 1: Daemon Startup and OS Recovery Guides (1-10)
1. OS-aware Ollama daemon start command resolver with log paths (96/100) [Implemented]
2. Detect macOS Homebrew vs Ollama.app launch instructions clearly (84/100)
3. Provide systemd user-service check command for Linux desktop users (85/100)
4. Provide Windows PowerShell service and tray startup instructions (84/100)
5. Include default Ollama port 11434 conflict check command per OS (83/100)
6. Surface copyable start command button right inside offline banner (87/100)
7. Show exact location of server.log on macOS, Linux, and Windows (82/100)
8. Detect common ECONNREFUSED vs ETIMEDOUT and map to daemon-stopped vs firewall (85/100)
9. Remind WSL2 users when Windows host Ollama needs OLLAMA_HOST=0.0.0.0 (84/100)
10. Link directly to local docs/common-errors.md section names in recovery text (80/100)

## Group 2: Installed Model Drift and Local Integrity (11-20)
11. Offline model digest and drift comparator against catalog specs (95/100) [Implemented]
12. Flag when a user installed a Q2 or Q3 quant manually under a catalog name (84/100)
13. Detect duplicate copies of the same base digest with different aliases (86/100)
14. Identify context-configured aliases whose base model was later removed (85/100)
15. Highlight models whose installed size differs sharply from catalog fileBytes (83/100)
16. Group local models by managed-by-extension vs user-installed in Diagnostics (84/100)
17. Surface quantization badge (Q4_K_M, Q8_0, etc.) parsed from Ollama details (82/100)
18. Flag models with empty or missing digest fields from corrupted pulls (81/100)
19. Show count of healthy vs drifted local models in Diagnostics summary (83/100)
20. Recommend 1-click re-create context copy when template patch version upgrades (85/100)

## Group 3: Disk Space Recovery and Safe Cleanup (21-30)
21. Disk cleanup savings planner ranking non-active models to reach target GB (94/100) [Implemented]
22. Never include the currently active model in automated cleanup suggestions (90/100)
23. Show exact cumulative GB freed as each candidate model is listed (86/100)
24. Flag when even removing all non-active models will not reach target free disk (85/100)
25. Prioritize unreferenced base tags before context aliases when freeing space (84/100)
26. Estimate Ollama partial-download temp space overhead (1.15x file size) (83/100)
27. Warn when disk free space drops below 5 GB safety floor for OS stability (86/100)
28. Calculate space reclaimed by removing all non-recommended catalog copies (82/100)
29. Show human-readable MB vs GB formatting for small vs large models (80/100)
30. Add dry-run cleanup plan summary to Copy Setup Report when disk is tight (81/100)

## Group 4: Pull Resilience and Error Classification (31-40)
31. Pull failure classifier and bounded backoff planner (93/100) [Implemented]
32. Never auto-retry disk-full or 404 manifest-missing errors (89/100)
33. Suggest checking disk space immediately on ENOSPC or no space left errors (88/100)
34. Suggest waiting and retrying on HTTP 429 or 503 registry responses (86/100)
35. Detect TLS or corporate proxy certificate errors in pull failures (84/100)
36. Detect corrupted sha256 mismatch during Ollama layer verify step (85/100)
37. Cap maximum automatic retry attempts to 3 with jitter-free deterministic schedule (84/100)
38. Preserve partial layer progress note since Ollama resumes completed blobs (83/100)
39. Distinguish DNS lookup failure from local daemon connection refusal (85/100)
40. Map HTTP 401/403 Hugging Face gated-repo errors to clear plain-English message (84/100)

## Group 5: Input Sanitization and Command Safety (41-50)
41. Strict Ollama tag sanitizer and parser blocking shell metacharacters (92/100) [Implemented]
42. Reject path traversal segments (..) in model tags and alias names (89/100)
43. Reject newline and null bytes in any string copied to CLI commands (88/100)
44. Validate alias length limits (<=128 chars) before calling /api/create (84/100)
45. Safely shell-quote model tags in bash and PowerShell copyable commands (87/100)
46. Reject non-ASCII control characters in Ollama error strings before display (85/100)
47. Validate numeric hardware simulator inputs against Infinity and negative numbers (86/100)
48. Sanitize model display names before inserting into Markdown reports (84/100)
49. Reject invalid port numbers (<1 or >65535) in custom ollamaBaseUrl (85/100)
50. Fuzz-test tag parser with adversarial shell injection payloads (87/100)

## Group 6: Multi-GPU and Heterogeneous Hardware Clarity (51-60)
51. Explain unified memory vs discrete VRAM clearly in 1 sentence per machine (84/100)
52. Handle dual-GPU detection output cleanly by picking highest VRAM card (83/100)
53. Detect Apple Silicon RAM tiers (8, 16, 18, 24, 32, 36, 48, 64, 96, 128 GB) cleanly (82/100)
54. Detect integrated Intel/AMD iGPU with tiny shared VRAM and route to system RAM (85/100)
55. Surface Linux ROCm vs Vulkan note for AMD RX 7000/8000 cards (81/100)
56. Handle zero-VRAM reported by virtualized Linux VMs gracefully (84/100)
57. Flag when usable memory is overridden by What-if simulator in all sub-panels (83/100)
58. Show memory headroom in GB after loading the recommended model (85/100)
59. Warn when macOS 16GB machine runs heavy Docker/browser alongside 9B model (82/100)
60. Keep hardware detection strictly read-only with short 3s shell timeouts (86/100)

## Group 7: Air-Gapped and Proxy-Aware Workflows (61-70)
61. Detect HTTP_PROXY/HTTPS_PROXY environment presence in Diagnostics hint (82/100)
62. Explain how to import a pre-downloaded GGUF file via local Modelfile (84/100)
63. Support already-installed models working 100% offline with zero HF requests (88/100)
64. Clearly label online-required buttons (Download) vs offline-safe actions (Check) (84/100)
65. Provide offline troubleshooting checklist when registry is unreachable (81/100)
66. Cache last catalog parse in memory so sidebar opens instantly (83/100)
67. Avoid blocking sidebar initial render while waiting on slow /api/ps (85/100)
68. Show explicit offline badge in Diagnostics without nagging modal popups (84/100)
69. Verify local /api/version check uses short 2.5s timeout so UI stays snappy (85/100)
70. Allow exporting anonymized setup report even when Ollama is completely stopped (84/100)

## Group 8: Extension Lifecycle and State Hygiene (71-80)
71. Prune deleted model names from installedByUs globalState on refresh (85/100)
72. Recover gracefully if globalState contains corrupted or non-array data (86/100)
73. Ensure concurrent refresh() calls coalesce rather than racing DOM updates (84/100)
74. Guard webview message handler against unknown or malformed message payloads (87/100)
75. Clear active pull lock automatically in finally block even on unexpected throw (88/100)
76. Reset What-if simulator override cleanly on single button click (82/100)
77. Keep extension activation time under 20ms by deferring hardware shell probes (86/100)
78. Avoid creating background intervals when the sidebar webview is hidden (85/100)
79. Re-sync status bar text immediately when active model is removed or healed (84/100)
80. Log diagnostic warnings to a dedicated OutputChannel instead of noisy popups (83/100)

## Group 9: Error Message Empathy and Plain English (81-90)
81. Replace raw HTTP status codes with plain-English cause and next step (86/100)
82. Keep every error toast under 140 characters with one clear action button (85/100)
83. Avoid jargon like ECONNREFUSED without immediately saying Ollama is not running (87/100)
84. Include exact model alias name in failure messages so multi-model users know which failed (83/100)
85. Differentiate model-not-found from server-not-running in every command handler (86/100)
86. Provide 1-click Copy Error Details button inside Diagnostics on failure (81/100)
87. Strip local home directory paths (/Users/name, /home/name) from error snippets (87/100)
88. Never blame the user for upstream Hugging Face or Ollama hiccups (82/100)
89. Show expected vs actual free disk GB side by side when preflight blocks a pull (85/100)
90. Keep all UI copy free of em dashes, exclamation bloat, and emojis (86/100)

## Group 10: Fake-Ollama Test Fidelity (91-100)
91. Simulate slow chunked NDJSON pull streams in fake Ollama HTTP test server (85/100)
92. Simulate mid-stream connection reset during pull in automated tests (86/100)
93. Simulate HTTP 500 and malformed JSON responses from /api/tags and /api/ps (87/100)
94. Simulate /api/show returning both patched and unpatched Qwen3.5 templates (86/100)
95. Test AbortSignal cancellation against live fake Ollama server (85/100)
96. Verify zero external network requests during full npm test suite run (89/100)
97. Assert fake Ollama server binds strictly to 127.0.0.1 ephemeral port 0 (88/100)
98. Test /api/delete 404 handling when model was already deleted externally (84/100)
99. Test /api/version missing or non-semver strings gracefully (84/100)
100. Verify every new error classifier branch with dedicated unit test assertions (88/100)
