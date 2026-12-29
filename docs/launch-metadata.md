# Launch metadata

Draft metadata for the public `jeeem/abliterated-models` repository. Nothing here has been published.

## GitHub repo description

1-click local abliterated coding models and zero-login codebase chat in VS Code. Works with or without GitHub Copilot.

## GitHub repo topics (20)

1. abliterated
2. uncensored
3. heretic
4. ollama
5. local-ai
6. local-llm
7. qwen
8. vscode-extension
9. vscode
10. codebase-chat
11. coding-assistant
12. offline
13. privacy
14. gguf
15. apple-silicon
16. ai-chat
17. ai-agent
18. local-coding
19. open-weights
20. llm

## Good first issues (GPU-free)

### 1. Add a Windows ARM64 laptop computer profile

Add `test-cases/computers/windows-arm64-laptop-16gb.json` and a matching file in `test-cases/picks/`. Use `npm run new-computer` to scaffold both, then run `npm run verify`.

Labels: good first issue, computer-profile

### 2. Add a Linux ARM64 computer profile

Add a 16 GB Linux ARM64 profile (for example a Raspberry Pi 5 or ARM cloud VM) in `test-cases/computers/` with its expected pick in `test-cases/picks/`. Run `npm run verify`.

Labels: good first issue, computer-profile

### 3. Add a MacBook Air M2 8 GB computer profile

The current 8 GB Mac profile is the M1. Add an M2 8 GB profile and expected pick so the 4B fallback stays covered on newer 8 GB Macs.

Labels: good first issue, computer-profile

### 4. Add a 6 GB VRAM NVIDIA laptop profile

Add a Windows or Linux laptop with an RTX 4050 or RTX 3060 Laptop GPU (6 GB VRAM) and 16 GB RAM, plus its expected pick.

Labels: good first issue, computer-profile

### 5. Add an Intel Arc desktop GPU profile

Add a desktop profile with an Intel Arc A770 (16 GB VRAM) and its expected pick, so Intel discrete GPUs are covered alongside NVIDIA and AMD.

Labels: good first issue, computer-profile

### 6. Add a 16 GB unified memory Windows Snapdragon profile

Add a Copilot+ PC style profile with 16 GB unified memory and its expected pick.

Labels: good first issue, computer-profile

### 7. Add a larger abliterated Qwen3.5 model to the catalog

Propose a Qwen3.5 14B or 27B abliterated GGUF in `catalog/models/` with the real Hugging Face repo, exact file name, byte size, SHA-256, and license. Leave memory and test results as `null` unless measured.

Labels: good first issue, model-catalog

### 8. Add a Q4_K_M abliterated model from another model family

Propose one abliterated coding model outside Qwen3.5 as a GGUF entry in `catalog/models/`, with exact metadata from Hugging Face. Leave measurements as `null` unless measured.

Labels: good first issue, model-catalog

### 9. Record measured 32K memory for the Huihui Qwen3.5 4B entry

Only the Huihui 9B entry has `memoryAtTestedContextBytes` filled in. If you have Ollama, load the 4B model at 32K context, record the `/api/ps` size, and paste the output. Skip this if you cannot run it.

Labels: model-catalog, measurement

### 10. Add a test that every catalog contextAlias is unique and tag-safe

Add a unit test that checks all `contextAlias` values in `catalog/models/` are unique and pass the sanitizer in `src/core/tag-sanitize.ts`.

Labels: good first issue, tests

### 11. Add a test that docs/catalog.md table rows match catalog/models

Add a unit test that reads `docs/catalog.md` and checks every model name in `catalog/models/` appears in the catalog table, so the table stays in sync. Do not put the catalog table back in the README.

Labels: good first issue, tests, documentation

### 12. Keep docs/common-errors.md anchors stable

Check that each error heading in `docs/common-errors.md` has a working GitHub anchor, and that `docs/how-it-works.md` links to those anchors. Keep the README free of the long error list.

Labels: good first issue, documentation
