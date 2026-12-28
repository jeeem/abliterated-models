/**
 * Picks a collision-safe Ollama alias so we never overwrite a custom model
 * that the user created themselves outside this extension.
 */
export function resolveSafeAlias(
  desiredAlias: string,
  existingTags: ReadonlySet<string>,
  ownedByUs: ReadonlySet<string>
): string {
  const normalizedExisting = new Set<string>();
  for (const tag of existingTags) {
    normalizedExisting.add(tag);
    normalizedExisting.add(tag.replace(/:latest$/, ""));
  }

  const normalizedOwned = new Set<string>();
  for (const tag of ownedByUs) {
    normalizedOwned.add(tag);
    normalizedOwned.add(tag.replace(/:latest$/, ""));
  }

  const base = desiredAlias.replace(/:latest$/, "");
  if (!normalizedExisting.has(base) || normalizedOwned.has(base)) {
    return base;
  }

  for (let i = 2; i <= 20; i++) {
    const candidate = `${base}-v${i}`;
    if (!normalizedExisting.has(candidate) || normalizedOwned.has(candidate)) {
      return candidate;
    }
  }

  return `${base}-ext`;
}
