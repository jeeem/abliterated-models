# Round 4: 100 New Feature Ideas (Top 5 Shipped in v0.4)

All 100 ideas below are new and distinct from Rounds 1, 2, and 3.
Scored out of 100 across: 1-click UX (20), local coding pain (20), zero tracking (20), low upkeep (20), GPU-free testability (20).

## Top 5 Selected and Implemented in v0.4

1. **Extension-managed total disk footprint calculator (96/100):** Computes exact total GB and per-model breakdown of all Ollama models installed by this extension, shown in Diagnostics.
2. **Loaded-memory conflict warning before loading another large model (95/100):** Checks /api/ps running models against usable memory and warns if loading a new 9B model would exceed RAM/VRAM, advising Unload first.
3. **Pre-click download time estimator by connection speed (94/100):** Displays realistic download time (e.g. ~7.5 min at 100 Mbps) on model cards in More models.
4. **Active editor file token-budget estimator (93/100):** Estimates whether the currently open editor file fits comfortably inside the configured coding context window and warns above 50% of num_ctx.
5. **Remote SSH / WSL / Dev Container localhost port-forwarding detector (92/100):** Detects remote VS Code sessions pointing at 127.0.0.1:11434 and shows a crisp port-forwarding hint in Diagnostics.

## Group 1: Storage and Disk Transparency (1-10)
1. Extension-managed total disk footprint calculator (96/100) [Implemented]
2. Show free disk remaining AFTER installing the recommended model (86/100)
3. Warn when free disk will drop below 10 GB after download (84/100)
4. Group Ollama tags that share the same GGUF digest so users see deduplicated disk cost (85/100)
5. Show disk savings of switching from 9B to 4B model (79/100)
6. Detect OLLAMA_MODELS custom directory from environment for accurate disk check (83/100)
7. Highlight unused extension-managed models not selected as active (78/100)
8. Show exact byte count tooltip on hover over rounded GB sizes (74/100)
9. Summarize total disk used by non-extension user Ollama models separately (77/100)
10. Warn if two extension aliases point to identical base model and context (80/100)

## Group 2: Multi-Model Memory Safety (11-20)
11. Loaded-memory conflict warning before loading another large model (95/100) [Implemented]
12. One-click "Unload others & Warm Up" action when switching models (85/100)
13. Show total memory currently occupied across all /api/ps entries (84/100)
14. Warn when running model's /api/ps context_length is smaller than targetContext (86/100)
15. Show remaining memory headroom after subtracting currently loaded models (85/100)
16. Detect when a model is about to expire from /api/ps expires_at timestamp (78/100)
17. Suggest 16K context when another 4B model stays permanently loaded (80/100)
18. Show memory savings of unloading idle models in GB (82/100)
19. Flag when system RAM is under 2 GB free before running live check (81/100)
20. Summarize peak memory needed for 1-click setup + check in Diagnostics (79/100)

## Group 3: Download Time and Bandwidth Clarity (21-30)
21. Pre-click download time estimator by connection speed (94/100) [Implemented]
22. Let user pick connection speed preset (25 / 100 / 500 Mbps) in Advanced (76/100)
23. Remember observed download speed from last pull to refine future estimates (80/100)
24. Show "Already downloaded (0 GB)" badge when base tag is already in Ollama (86/100)
25. Show "Context copy only (<1 MB)" note when base tag exists and only /api/create runs (85/100)
26. Format ETA cleanly as "<1 min", "3m 20s", or "1h 12m" (82/100)
27. Smooth noisy MB/s readings with a rolling window average (83/100)
28. Show manifest verification phase distinctly from blob download phase (78/100)
29. Show resume indicator when Ollama starts pull above 5% already completed (81/100)
30. Add unit tests for slow (1 Mbps) and gigabit (1000 Mbps) ETA edge cases (80/100)

## Group 4: Editor and Context Budget Helpers (31-40)
31. Active editor file token-budget estimator (93/100) [Implemented]
32. Estimate token count of currently selected code snippet in editor (78/100)
33. Warn when open workspace contains huge generated bundle files (>1 MB) (77/100)
34. Show how many average 300-line source files fit in 8K vs 16K vs 32K context (81/100)
35. Suggest closing unrelated huge tabs when context budget is tight (74/100)
36. Reserve 4K tokens for system prompt + tool definitions in budget calculation (85/100)
37. Show estimated remaining conversation turns at current context size (79/100)
38. Quick command to inspect token budget of active file in notification (78/100)
39. Detect binary or minified single-line files in active editor cleanly (80/100)
40. Document 32K token budget math in docs/architecture.md (77/100)

## Group 5: Remote, WSL, and Container Environments (41-50)
41. Remote SSH / WSL / Dev Container localhost port-forwarding detector (92/100) [Implemented]
42. Suggest host.docker.internal:11434 when running inside a Dev Container (84/100)
43. Suggest checking Windows Firewall for WSL2 mirrored vs NAT networking (80/100)
44. Detect GitHub Codespaces environment and warn that local Ollama needs a tunnel (82/100)
45. Show copyable ssh -L 11434:127.0.0.1:11434 command in Diagnostics when on SSH remote (83/100)
46. Detect when extension runs in UI vs Workspace extensionKind cleanly (81/100)
47. Include remote environment type (local/wsl/ssh/container) in anonymized Setup Report (83/100)
48. Warn when remote Linux server has no GPU while local laptop does (76/100)
49. Allow testing custom Ollama URL without saving to settings first (77/100)
50. Document WSL2 and Dev Container setup in docs/common-errors.md (81/100)

## Group 6: Model Card Information Architecture (51-60)
51. Group More models by rating tier when >10 models exist (78/100)
52. Show concise 1-line "Best for" tag per model (e.g. "16 GB Macs", "8 GB laptops") (82/100)
53. Show exact quantization bit-width note (Q4_K_M = 4-bit medium) (77/100)
54. Highlight the currently recommended hero model inside More models list (80/100)
55. Show "Patched copy" vs "Base copy" indicator on installed models (81/100)
56. Collapse model notes by default so cards stay compact (79/100)
57. Show license short link (Apache-2.0) cleanly (76/100)
58. Show "Untested" pill distinctly from "Pilot passed" and "Verified" (82/100)
59. Add quick "Set as active" button on installed models in More models (83/100)
60. Show context copy alias name on installed cards so user knows what to pick in Chat (86/100)

## Group 7: Command Palette and Keyboard Flows (61-70)
61. Command: Unload All Running Models (83/100)
62. Command: Open Abliterated Models Sidebar directly (81/100)
63. Command: Show Detected Hardware Summary in notification (79/100)
64. Command: Copy Recommended Model ollama pull Command (80/100)
65. Command: Run Setup Diagnostics and show summary (82/100)
66. Command: Compare Two Catalog Models via QuickPick (78/100)
67. Command: Switch Context Size (Auto / 32K / 16K / 8K) via QuickPick (80/100)
68. Command: Toggle Fast Coding Mode via Command Palette (81/100)
69. Command: Remove an Extension-Managed Model via QuickPick (80/100)
70. Group all commands under "Abliterated Models:" prefix consistently (85/100)

## Group 8: Hardware Simulator Enhancements (71-80)
71. One-click preset buttons in simulator (8 GB Mac, 16 GB Mac, 12 GB RTX) (82/100)
72. Show clear "Simulated hardware active" banner above hero card when overriding (85/100)
73. Prevent 1-click download from using simulated disk/RAM to bypass real pre-flight guard (88/100)
74. Show delta between real hardware and simulated hardware (76/100)
75. Allow simulating GPU vendor (Apple / NVIDIA / CPU) in simulator (78/100)
76. Export simulated profile as JSON for testing PR ideas (77/100)
77. Validate simulator inputs reject negative or >4096 GB values (83/100)
78. Reset simulator automatically when VS Code reloads (81/100)
79. Show which models changed rating under simulation (79/100)
80. Add unit tests for simulator edge cases (0 GB disk, fractional 10.7 GB RAM) (84/100)

## Group 9: Model Testing and Benchmark Honesty (81-90)
81. Never display "Verified" unless tasksRun >= 10 and tasksPassed >= 6 (87/100)
82. Distinguish "Pilot passed (1/1)" from "Full suite passed" in plain English (86/100)
83. Record exact Ollama version used in testResult metadata (80/100)
84. Show date of last catalog verification in Diagnostics (77/100)
85. Add unit test verifying untested models have null memoryAtTestedContextBytes (85/100)
86. Add unit test verifying pilot models have validToolCalls <= totalToolCalls (84/100)
87. Warn in PR template against copying another model's measured RAM (81/100)
88. Support optional refusal-rate note field in ModelEntry schema (75/100)
89. Add check option to verify model respects temperature 0 determinism (76/100)
90. Document exact Step 1 measurement methodology in docs/benchmarks.md (80/100)

## Group 10: UX Micro-Polish (91-100)
91. Disable Install button while pre-flight check is running to prevent double-click (83/100)
92. Show subtle spinner text during /api/show audit on slow disks (78/100)
93. Keep hero card height compact (<180px) so drawers are visible without scrolling (86/100)
94. Use consistent "GB" (1 decimal) formatting everywhere in UI and reports (84/100)
95. Ensure every button has a clear verb-first label (Install, Check, Unload, Remove) (85/100)
96. Avoid jargon like "GGUF quantized KV cache" on the hero card (87/100)
97. Show clear feedback toast after Copy Setup Report and Export Profile JSON (83/100)
98. Keep safety note to one calm sentence with zero scare wording (86/100)
99. Keep footer credit to Ollama's official extension visible at bottom (84/100)
100. Verify webview renders cleanly in light, dark, and high-contrast themes (85/100)
