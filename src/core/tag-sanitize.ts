export interface ParsedOllamaTag {
  raw: string;
  registry: string | null;
  namespace: string | null;
  repository: string;
  tag: string;
}

export interface SanitizeTagResult {
  valid: boolean;
  sanitized: string;
  reason: string | null;
}

const SAFE_TAG_RE = /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,199}$/;

export function sanitizeOllamaTag(raw: string): SanitizeTagResult {
  const trimmed = (raw ?? "").trim();
  if (trimmed.length === 0) {
    return { valid: false, sanitized: "", reason: "Model tag cannot be empty." };
  }
  if (trimmed.length > 200) {
    return { valid: false, sanitized: "", reason: "Model tag exceeds 200 characters." };
  }
  if (trimmed.includes("..")) {
    return { valid: false, sanitized: "", reason: "Model tag cannot contain path traversal (..)." };
  }
  if (/[`$;|&<>\\\r\n\t\0'"]/.test(trimmed)) {
    return { valid: false, sanitized: "", reason: "Model tag contains unsafe shell or control characters." };
  }
  if (!SAFE_TAG_RE.test(trimmed)) {
    return { valid: false, sanitized: "", reason: "Model tag contains unsupported characters." };
  }
  const colonCount = (trimmed.match(/:/g) ?? []).length;
  if (colonCount > 1) {
    return { valid: false, sanitized: "", reason: "Model tag cannot contain more than one colon." };
  }
  return { valid: true, sanitized: trimmed, reason: null };
}

export function parseOllamaTag(raw: string): ParsedOllamaTag | null {
  const checked = sanitizeOllamaTag(raw);
  if (!checked.valid) return null;

  const [pathPart, tagPart] = checked.sanitized.split(":");
  const tag = tagPart && tagPart.length > 0 ? tagPart : "latest";
  const segments = pathPart.split("/").filter((s) => s.length > 0);
  if (segments.length === 0) return null;

  if (segments.length === 1) {
    return { raw: checked.sanitized, registry: null, namespace: null, repository: segments[0], tag };
  }
  if (segments.length === 2) {
    return { raw: checked.sanitized, registry: null, namespace: segments[0], repository: segments[1], tag };
  }
  return {
    raw: checked.sanitized,
    registry: segments[0],
    namespace: segments[1],
    repository: segments.slice(2).join("/"),
    tag,
  };
}
