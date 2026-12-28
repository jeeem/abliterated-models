# 50 Feature Ideas (and Top 10 Shipped in v0.2)

Each idea was scored from 1 to 5 against five goals: streamlined 1-click UX, solves real local coding pain, zero backend or tracking, low upkeep, and testable without a GPU (max 25).

## Top 10 Selected and Implemented in v0.2

1. **1-Click Install & Set Up pipeline with smart Auto context downgrade (25/25):** One button pulls the model, sets 32K (or auto-downgrades to 16K/8K when 32K barely misses), patches the late-system-message template bug, runs the tool check, and turns into Open Chat.
2. **Pull progress with transfer speed (MB/s) and ETA (24/25):** Pure `PullProgressTracker` gives live speed and remaining time during 5.6 GB downloads.
3. **One-click Fix & Retry error recovery (24/25):** Maps unreachable Ollama, disk full, incomplete stream, proxy/redirect blocks, and OOM errors to plain fixes and a single recovery button.
4. **Inline Ollama.ollama extension detection + 1-click Install (24/25):** Detects if Ollama's official VS Code chat extension is missing and offers a one-click install button.
5. **Collision-safe Ollama alias naming (23/25):** Never overwrites a custom Ollama model alias the user created outside this extension.
6. **1-click Copy ollama CLI command fallback (23/25):** Copies `ollama pull <tag>` when a corporate proxy or CDN redirect blocks direct pull.
7. **VS Code Getting Started Walkthrough (23/25):** Built-in 3-step walkthrough in `package.json` for zero-friction first run.
8. **Keyboard-first Command Palette Quick Setup (23/25):** `Abliterated Models: 1-Click Quick Setup` sets up the best model without opening the sidebar.
9. **Strict local-only privacy audit test (23/25):** Automated test scans `src/` to verify zero telemetry and zero unexpected outbound URLs.
10. **Automated `npm run verify` + `scripts/check-docs.mjs` (23/25):** Single command verifies TypeScript compile, all unit/fake-server tests, and clean docs.

## Group 1: First-Run & 1-Click Setup (1-10)
1. 1-Click Install & Set Up pipeline with Auto context downgrade (25/25) [Implemented]
2. Inline Ollama.ollama extension detection + 1-click Install (24/25) [Implemented]
3. VS Code Getting Started Walkthrough (23/25) [Implemented]
4. Keyboard-first Command Palette Quick Setup (23/25) [Implemented]
5. Pull progress with MB/s speed and ETA (24/25) [Implemented]
6. One-click Fix & Retry error recovery (24/25) [Implemented]
7. Quick Copy CLI command fallback (23/25) [Implemented]
8. Welcome notification on first install with "Pick my model" action (18/25)
9. Auto-start Ollama app prompt on macOS/Windows when installed but stopped (17/25)
10. Preset selector for "Coding" vs "Quick Chat" on first launch (16/25)

## Group 2: Reliability & Template Fixes (11-20)
11. Collision-safe Ollama alias naming (23/25) [Implemented]
12. Auto-detect and patch late system message template bug (25/25) [Shipped in v0.2 core]
13. Verify tool call JSON schema compliance on check (22/25) [Shipped in v0.2 core]
14. Detect Ollama version older than 0.17.6 and warn about missing features (20/25)
15. Verify downloaded GGUF digest matches catalog SHA-256 after pull (19/25)
16. Detect low swap / memory pressure on Linux before loading 32K context (18/25)
17. Automatic retry with backoff on transient localhost socket reset (18/25)
18. Check if port 11434 is occupied by a non-Ollama process (17/25)
19. Export custom Modelfile preview before creating context copy (17/25)
20. Detect vision-only GGUF variants and warn about extra VRAM usage (16/25)

## Group 3: Speed, Memory & Hardware (21-30)
21. Live /api/ps memory monitor and one-click Unload (24/25) [Shipped in v0.2 core]
22. Fast coding mode toggle (thinking off) for CPU and laptop users (24/25) [Shipped in v0.2 core]
23. Context size selector 8K / 16K / 32K / Auto (24/25) [Shipped in v0.2 core]
24. Hardware "What if" simulator for VMs and contributors (23/25) [Shipped in v0.2 core]
25. Show estimated tokens/sec tier (Fast GPU, Hybrid, Slow CPU) (20/25)
26. Auto-unload idle model when VS Code closes (18/25)
27. Warn when laptop is on battery power before running heavy CPU checks (17/25)
28. Support multi-GPU VRAM sum detection on Linux/Windows workstations (18/25)
29. Show KV-cache quantization option (q8_0 / q4_0) for tight 16 GB Macs (20/25)
30. Keep-alive duration selector (5m / 15m / 1h) in Advanced settings (18/25)

## Group 4: Catalog, Discovery & Transparency (31-40)
31. Sidebar filter pills, search box, and sort modes (23/25) [Shipped in v0.2 core]
32. Direct Hugging Face repo and license links on each model card (22/25) [Shipped in v0.2 core]
33. Weekly Hugging Face metadata drift checker script (24/25) [Shipped in v0.2 core]
34. Show measured vs estimated memory badge clearly (21/25)
35. Compare two catalog models side-by-side (size, context, test score) (18/25)
36. Community benchmark notes link per model JSON (19/25)
37. Filter by quantization family (Q4_K_M, Q5_K_M, Q8_0) (17/25)
38. Flag deprecated or removed Hugging Face repos in sidebar (18/25)
39. Custom user catalog folder setting for private local GGUFs (19/25)
40. Show approximate download time on 100 Mbps connection before clicking (17/25)

## Group 5: Diagnostics, Privacy & Contributor Workflow (41-50)
41. Strict local-only privacy/network audit test in CI (23/25) [Implemented]
42. Automated npm run verify + scripts/check-docs.mjs (23/25) [Implemented]
43. Copyable anonymized Setup Report for GitHub issues (24/25) [Shipped in v0.2 core]
44. Test any installed local Ollama model from sidebar or Command Palette (24/25) [Shipped in v0.2 core]
45. Safe removal confirmation showing exact disk space freed (23/25) [Shipped in v0.2 core]
46. Interactive CLI script to generate a new computer profile JSON for PRs (20/25)
47. Export/import extension settings snapshot for syncing across machines (17/25)
48. Dedicated VS Code Output Channel logging all Ollama API timings (20/25)
49. Snapshot test for generated webview HTML CSP headers (19/25)
50. Pre-commit hook template running npm run verify (18/25)
