# Round 10: 100 New Feature Ideas (Top 5 Shipped in v0.6)

All 100 ideas below are new and distinct from Rounds 1 through 9.
Scored out of 100 across: 1-click UX (20), local coding pain (20), zero tracking (20), low upkeep (20), GPU-free testability (20).

## Top 5 Selected and Implemented in v0.6

1. **GGUF SHA-256 verification command builder (97/100):** Pure `buildChecksumVerifyCommand(model, os)` and `verifySha256Match(expected, actual)` generate OS-native SHA-256 check commands and validate hex digests against the catalog's pinned sha256.
2. **Model license compliance and usage classifier (95/100):** Pure `classifyModelLicense(license)` categorizes Apache-2.0, MIT, Qwen, Llama, and custom licenses into permissive, attribution/notice, or review-needed with plain-English team guidance.
3. **Sensitive-data redaction sanitizer for diagnostics (96/100):** Pure `redactSensitiveText(text)` strips local usernames, home directory paths, IP addresses, and bearer/API tokens from diagnostic reports before clipboard copy.
4. **Jinja chat template safety and tool-block linter (94/100):** Pure `lintChatTemplate(template)` checks Ollama model templates for missing .Tools handling, missing .ToolCalls output, unbalanced Jinja tags, and late-system-message raise_exception traps.
5. **Air-gapped GGUF transfer manifest generator (93/100):** Pure `buildAirgapManifest(model)` generates a deterministic JSON manifest with exact Hugging Face URL, filename, byte size, pinned SHA-256, and offline ollama create instructions.

## Group 1: Cryptographic Checksum and Supply-Chain Integrity (1-10)
1. GGUF SHA-256 verification command builder and hex digest matcher (97/100) [Implemented]
2. Generate macOS shasum -a 256 command with expected catalog digest (88/100)
3. Generate Linux sha256sum --check one-liner for downloaded GGUF (88/100)
4. Generate Windows PowerShell Get-FileHash -Algorithm SHA256 check (87/100)
5. Reject non-64-hex-character strings in verifySha256Match (89/100)
6. Compare SHA-256 case-insensitively after trimming whitespace (86/100)
7. Verify every catalog model JSON has a non-empty pinned 64-hex sha256 (90/100)
8. Show truncated 12-char SHA-256 fingerprint badge in More models drawer (83/100)
9. Warn if a local GGUF file size differs from catalog fileBytes (86/100)
10. Add Command Palette action to copy SHA-256 verify command (85/100)

## Group 2: License Clarity and Team Governance (11-20)
11. Model license compliance and usage classifier (95/100) [Implemented]
12. Classify Apache-2.0 and MIT as permissive commercial-friendly (88/100)
13. Flag Qwen and Llama community licenses with plain attribution note (86/100)
14. Flag unknown or empty license strings as review-needed (89/100)
15. Include license tier summary in catalog audit CLI output (85/100)
16. Filter More models list to permissive-only licenses when requested (82/100)
17. Show license link alongside Hugging Face source link in model details (84/100)
18. Never give legal advice; label summaries as informational only (87/100)
19. Verify every catalog model declares a non-empty license string (88/100)
20. Include license classification in air-gapped transfer manifest (83/100)

## Group 3: Diagnostic Privacy and PII Redaction (21-30)
21. Sensitive-data redaction sanitizer for diagnostics and reports (96/100) [Implemented]
22. Redact macOS /Users/<name> paths to /Users/<redacted> (90/100)
23. Redact Linux /home/<name> paths to /home/<redacted> (90/100)
24. Redact Windows C:\Users\<name> paths to C:\Users\<redacted> (89/100)
25. Redact private IPv4 addresses while preserving 127.0.0.1 localhost (88/100)
26. Redact sk-... and hf_... and Bearer tokens if ever present in errors (91/100)
27. Run redactSensitiveText automatically inside Copy Setup Report (92/100)
28. Run redactSensitiveText on error messages before showing recovery copy (86/100)
29. Add automated unit tests with fake usernames, IPs, and tokens (90/100)
30. Guarantee redaction is idempotent when called twice (87/100)

## Group 4: Jinja Chat Template Security and Linting (31-40)
31. Jinja chat template safety and tool-block linter (94/100) [Implemented]
32. Detect missing .Tools reference in models marked supportsTools=true (89/100)
33. Detect missing .ToolCalls rendering block in assistant turns (87/100)
34. Detect unbalanced {% if %} / {% endif %} or {% for %} / {% endfor %} (88/100)
35. Detect raise_exception system-message guards before runtime failure (90/100)
36. Return structured severity list (error, warning, ok) from template linter (86/100)
37. Surface template lint status inside Diagnostics drawer (84/100)
38. Run template linter automatically after patching a model template (88/100)
39. Verify patched Qwen3.5 template passes linter with zero errors (89/100)
40. Test linter against valid, broken, and empty template fixtures (87/100)

## Group 5: Air-Gapped and Offline Enterprise Transfers (41-50)
41. Air-gapped GGUF transfer manifest generator (93/100) [Implemented]
42. Include exact Hugging Face resolve URL for offline downloader script (88/100)
43. Include exact fileBytes and pinned sha256 in manifest JSON (89/100)
44. Include offline Modelfile referencing local ./<hfFile> path (87/100)
45. Include step-by-step verify-then-create shell instructions in manifest (86/100)
46. Add Command Palette command to copy Air-Gapped Transfer Manifest (85/100)
47. Validate manifest JSON schema in automated tests (86/100)
48. Keep manifest deterministic with sorted keys and no local machine info (87/100)
49. Support generating multi-model bundle manifest for team mirror (81/100)
50. Document air-gapped workflow briefly in README (80/100)

## Group 6: Webview CSP and Input Hardening (51-60)
51. Validate every webview postMessage command against an explicit allowlist (88/100)
52. Reject modelId payloads containing path traversal or control chars (89/100)
53. Escape all dynamic template strings with pure escapeHtml helper (87/100)
54. Ensure webview CSP blocks all remote scripts, images, and fonts (90/100)
55. Verify nonce uniqueness on every webview HTML render (86/100)
56. Sanitize clipboard-bound CLI commands against newline injection (88/100)
57. Audit all regexes in src/core/ for catastrophic backtracking safety (84/100)
58. Disallow file:// or javascript: URLs in any rendered anchor href (90/100)
59. Enforce strict JSON parsing with helpful error messages on bad catalog files (85/100)
60. Add regression tests for malicious model names in HTML rendering (87/100)

## Group 7: Ollama Endpoint Trust Boundaries (61-70)
61. Warn clearly when ollamaBaseUrl points to a non-loopback host (87/100)
62. Block credential-bearing URLs (http://user:pass@host) in url-guard (89/100)
63. Reject URLs with query strings or fragments in ollamaBaseUrl (86/100)
64. Verify HTTP redirects are not blindly followed to external hosts (85/100)
65. Limit Ollama JSON response body parsing size for safety (82/100)
66. Timeout hanging /api/tags calls cleanly without freezing sidebar (86/100)
67. Never send workspace files or git diffs during post-install check (92/100)
68. Keep privacy.test.ts scanning all new src/ files for stray URLs (91/100)
69. Document local-only network guarantee in SECURITY.md (85/100)
70. Verify zero child_process shell=true calls with unsanitized input (89/100)

## Group 8: Safe Model Removal and Rollback (71-80)
71. Verify model name exists in installed list before issuing DELETE /api/delete (86/100)
72. Distinguish extension-managed aliases from user-created custom models (88/100)
73. Never auto-delete base model blobs without explicit user confirmation (91/100)
74. Show exact alias and base model names in delete confirmation prompt (87/100)
75. Clean up globalState activeModel if the deleted model was active (88/100)
76. Offer Undo note showing exact ollama pull command if user changes mind (81/100)
77. Guard against deleting the currently pulling model (86/100)
78. Prevent double-click duplicate delete requests (84/100)
79. Log removed model tag and reclaimed bytes in OutputChannel (80/100)
80. Test delete safety with fake Ollama server returning 404 gracefully (85/100)

## Group 9: Catalog Pinning and Provenance (81-90)
81. Verify every hfRepo follows strict owner/repo format (87/100)
82. Verify every hfFile ends in .gguf with no path separators (88/100)
83. Verify ollamaTag starts with hf.co/ and matches hfRepo (89/100)
84. Flag any catalog model missing testResult date or notes (85/100)
85. Verify abliterated boolean is explicitly declared on every entry (86/100)
86. Track upstream Hugging Face repo URL consistently in audit report (83/100)
87. Check that contextAlias never collides with another model's ollamaTag (88/100)
88. Validate recommendedContext is a power-of-two multiple of 1024 (84/100)
89. Keep catalog JSON files formatted with deterministic 2-space indent (82/100)
90. Run check-models workflow weekly to catch deleted upstream files (86/100)

## Group 10: Zero-Dependency Supply-Chain Posture (91-100)
91. Enforce zero runtime dependencies in package.json via automated test (91/100)
92. Keep devDependencies minimal (TypeScript + @types only) (88/100)
93. Pin Node >= 20 engine compatibility with built-in node:test and fetch (87/100)
94. Verify .vsix package contains zero node_modules runtime bloat (89/100)
95. Exclude docs/ and test-cases/ from .vsix if not needed at runtime (82/100)
96. Verify LICENSE file is bundled inside packaged .vsix (86/100)
97. Keep all helper scripts in scripts/ using Node built-ins only (88/100)
98. Audit package-lock.json has no unexpected postinstall scripts (85/100)
99. Verify compiled out/ matches clean tsc build with zero warnings (87/100)
100. Keep SECURITY.md vulnerability reporting instructions concise and clear (84/100)
