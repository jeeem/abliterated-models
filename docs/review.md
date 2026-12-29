# Review standard

This page is for maintainers and reviewers. Keep `README.md` short.

## Merge only when all of these are true

1. The pull request links one open issue and does only that issue.
2. `npm run verify` passes on the latest commit.
3. The diff is small enough to read in one sitting. Split large work.
4. `README.md` stays a short start page. Details go in `docs/`.
5. `src/core/` stays free of `vscode` imports.
6. No new runtime dependencies unless the maintainer asked for them.
7. No keys, tokens, private paths, model files, or install scripts from strangers.
8. Catalog entries include the real Hugging Face repo, file name, byte size, SHA-256, and license.

## What can merge after review

- Docs in `docs/`
- Tests
- Computer profiles in `test-cases/`

## What always waits for the maintainer

- Source code in `src/`
- Catalog files in `catalog/models/`
- Workflows, dependencies, and release files

## Claim rules

- One person, one claimed issue, one open pull request.
- Comment on the issue before starting.
- If there is no pull request after 5 days, the issue can be given to someone else.
- Do not open a pile of pull requests on the same day.
