# Round 12: 100 New Feature Ideas (Top 5 Shipped in v0.6)

All 100 ideas below are new and distinct from Rounds 1 through 11.
Scored out of 100 across: 1-click UX (20), local coding pain (20), zero tracking (20), low upkeep (20), GPU-free testability (20).

## Top 5 Selected and Implemented in v0.6

1. **Catalog freshness and staleness auditor (96/100):** Pure `auditCatalogFreshness(models, todayIso, staleDays)` flags models with missing test results, stale test dates, or pilot-only status, wired into `scripts/audit-catalog.mjs` (`npm run audit-catalog`).
2. **Settings migration and schema validator (95/100):** Pure `validateExtensionSettings(raw)` validates and normalizes all `abliteratedModels.*` settings with safe fallbacks and clear user-facing warnings when `settings.json` has invalid values.
3. **Extension health and readiness scorecard (94/100):** Pure `computeReadinessScore(input)` turns Ollama reachability, version check, VS Code Ollama extension status, active model health, and free disk into a 0-100 score plus ordered next steps.
4. **Hardware profile normalizer and change detector (93/100):** Pure `diffHardwareProfiles(before, after)` detects meaningful RAM, GPU, or free-disk (>5 GB) shifts between sessions so recommendations stay fresh.
5. **Release notes and catalog summary generator (92/100):** Pure `buildCatalogSummaryMarkdown(models, computers)` generates a plain-English, zero-emoji, zero-em-dash Markdown summary of catalog models, licenses, and hardware coverage.

## Group 1: Catalog Freshness and Quality Gates (1-10)
1. Catalog freshness and staleness auditor with CLI script npm run audit-catalog (96/100) [Implemented]
2. Flag models whose testResult.date is older than configurable staleDays (89/100)
3. Flag models with null testResult as untested (90/100)
4. Distinguish pilot-passed from full passed status in freshness summary (86/100)
5. Report exact age in days for each catalog model's last test (85/100)
6. Support --strict flag in audit-catalog to fail CI on untested models (87/100)
7. Run catalog integrity, license, and freshness checks in one CLI pass (88/100)
8. Handle invalid ISO dates cleanly without throwing NaN errors (87/100)
9. Print concise pass/warn counts for GitHub Actions logs (85/100)
10. Add automated unit tests for fresh, stale, pilot, and untested entries (89/100)

## Group 2: Settings Validation and Resilience (11-20)
11. Settings migration and schema validator for abliteratedModels.* (95/100) [Implemented]
12. Clamp invalid defaultContextTokens to nearest supported tier (8192/16384/32768) (89/100)
13. Fall back to http://127.0.0.1:11434 when ollamaBaseUrl fails url-guard (91/100)
14. Coerce non-boolean preferFastMode and showStatusBarItem safely (87/100)
15. Return actionable warning messages for each corrected setting (88/100)
16. Strip trailing slashes from ollamaBaseUrl automatically (86/100)
17. Validate settings before constructing OllamaClient in extension.ts (89/100)
18. Report any corrected settings inside Diagnostics drawer (84/100)
19. Never crash extension activation on malformed user settings.json (92/100)
20. Test validator with empty, partial, corrupted, and valid settings objects (88/100)

## Group 3: Readiness Scorecard and Onboarding Clarity (21-30)
21. Extension health and readiness scorecard (0-100) with ordered next steps (94/100) [Implemented]
22. Award weighted points for Ollama reachable, version ok, model installed, active checked, and disk ok (88/100)
23. Return ordered action checklist so user fixes the highest-impact blocker first (90/100)
24. Classify readiness into Ready, Almost ready, or Needs setup (87/100)
25. Show concise readiness score inside collapsed Diagnostics drawer (86/100)
26. Include readiness score and blockers in Copy Setup Report (85/100)
27. Detect when Ollama.ollama VS Code extension is missing and list it as next step (88/100)
28. Detect when free disk is under 5GB and list cleanup as next step (86/100)
29. Keep scorecard calculation 100% pure and deterministic (89/100)
30. Test readiness scorecard across 0%, partial, and 100% ready states (88/100)

## Group 4: Hardware Change Detection (31-40)
31. Hardware profile normalizer and change detector between sessions (93/100) [Implemented]
32. Detect RAM increase or decrease and report exact GB delta (87/100)
33. Detect GPU vendor or VRAM change (e.g. eGPU connected) (86/100)
34. Detect free disk swings larger than 5GB threshold (88/100)
35. Ignore tiny <5GB OS cache fluctuations to prevent noisy alerts (89/100)
36. Detect OS or architecture change when syncing settings across machines (85/100)
37. Return plain-English summary of what changed on the machine (86/100)
38. Trigger recommendation refresh only when meaningful hardware shift occurs (85/100)
39. Keep diff output free of sensitive hostnames or serial numbers (90/100)
40. Test hardware diff on identical, disk-drop, RAM-upgrade, and GPU-swap pairs (87/100)

## Group 5: Release Automation and Documentation Sync (41-50)
41. Release notes and catalog summary Markdown generator (92/100) [Implemented]
42. Summarize total verified models, parameter range, and license counts (87/100)
43. Summarize total computer profiles and 1-click coverage percentage (88/100)
44. Guarantee generated Markdown has zero emojis and zero em dashes (91/100)
45. Print release summary via npm run audit-catalog -- --summary (86/100)
46. Verify package.json version matches CHANGELOG.md top heading in check-docs (90/100)
47. Verify all Round 1 through Round 12 docs exist in check-docs.mjs (89/100)
48. Check that README command list stays aligned with package.json commands (85/100)
49. Keep CHANGELOG entries scannable with short plain-English bullets (87/100)
50. Test release summary output against check-docs hygiene rules (88/100)

## Group 6: Test Suite Speed and Maintainability (51-60)
51. Keep full npm test runtime under 3 seconds with zero external I/O (88/100)
52. Run fake-Ollama HTTP tests on ephemeral port 0 to avoid port collisions (89/100)
53. Organize chunk tests cleanly by round for easy traceability (86/100)
54. Verify every new src/core/ module has at least one happy-path and edge-case test (89/100)
55. Keep strict TypeScript compiler checks enabled (strict: true) (90/100)
56. Verify zero unused imports or dead exports in new modules (85/100)
57. Avoid flaky wall-clock timers in unit tests by passing todayIso explicitly (89/100)
58. Test all CLI scripts via execFileSync in automated test suite (87/100)
59. Verify compiled out/ artifacts exist before packaging .vsix (86/100)
60. Keep test fixtures anonymized and committed in test-cases/ (87/100)

## Group 7: Packaging and VSIX Hygiene (61-70)
61. Remove stale older .vsix files when bumping version so root stays clean (88/100)
62. Verify .vsix zip file count and size stay lean after every build (87/100)
63. Include LICENSE, README.md, CHANGELOG.md, media/, catalog/, and out/ in .vsix (88/100)
64. Exclude raw TypeScript tests and node_modules from packaged .vsix via .vscodeignore (86/100)
65. Verify package.json icon and sidebar SVG paths exist before packaging (85/100)
66. Keep extension activationEvents empty for lazy VS Code activation (87/100)
67. Verify all contributed commands in package.json are registered in extension.ts (90/100)
68. Verify all contributed settings have clear descriptions and safe defaults (86/100)
69. Test packaged .vsix metadata matches package.json version (85/100)
70. Keep tarball sync bundle clean without node_modules (87/100)

## Group 8: Error Message Clarity and Actionability (71-80)
71. Ensure every core error message says what happened and what to try next (88/100)
72. Avoid raw stack traces in VS Code toast notifications (87/100)
73. Keep all UI copy free of em dashes and emojis (91/100)
74. Use consistent GB (1 decimal) and K-token (8K/16K/32K) formatting everywhere (86/100)
75. Provide plain-English fallback when Ollama returns non-JSON error text (85/100)
76. Include copyable fix command whenever a preflight check fails (86/100)
77. Keep warning messages under 160 characters for narrow sidebars (84/100)
78. Use consistent terminology (active model, configured copy, base model) (85/100)
79. Verify error recovery links point only to allowed local/official URLs (89/100)
80. Test error formatting with empty and malformed Error objects (85/100)

## Group 9: Contributor and Catalog PR Ergonomics (81-90)
81. Document how to add a new model and run check-models + diff-picks + audit-catalog (85/100)
82. Provide one-command npm run verify that runs compile, tests, and doc checks (90/100)
83. Keep src/core/ modules small, single-purpose, and dependency-free (89/100)
84. Export clear TypeScript interfaces for every core helper's input and output (87/100)
85. Keep JSDoc comments concise on exported pure functions (83/100)
86. Ensure new-computer script generates schema-valid JSON every time (85/100)
87. Keep print-matrix and diff-picks outputs deterministic across OSes (86/100)
88. Verify LF line endings and UTF-8 encoding across all docs and JSON (84/100)
89. Keep CONTRIBUTING.md aligned with current npm script names (83/100)
90. Add automated check that all package.json commands exist in extension.ts (89/100)

## Group 10: Long-Term Architecture Guardrails (91-100)
91. Maintain 100% separation between pure src/core/ and VS Code UI layer (92/100)
92. Keep zero telemetry and strict local-only URL allowlist in privacy.test.ts (93/100)
93. Keep 1-click hero card uncluttered across every future release (94/100)
94. Require GPU-free automated test coverage for every shipped feature (91/100)
95. Keep zero runtime npm dependencies across every release (92/100)
96. Prefer pure functions over mutable class singletons for easy testing (88/100)
97. Guard all external process and network calls behind clean interfaces (87/100)
98. Keep webview HTML generation pure and CSP-compliant (89/100)
99. Track all 1,000 brainstormed ideas cleanly across Rounds 3 through 12 docs (88/100)
100. Verify live Ollama smoke check passes before every version bump (91/100)
