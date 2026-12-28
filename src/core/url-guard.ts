export interface UrlValidationResult {
  valid: boolean;
  normalizedUrl: string | null;
  isLocalhost: boolean;
  warning: string | null;
  error: string | null;
}

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

export function validateOllamaBaseUrl(raw: string): UrlValidationResult {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) {
    return {
      valid: false,
      normalizedUrl: null,
      isLocalhost: false,
      warning: null,
      error: "Ollama base URL cannot be empty.",
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      normalizedUrl: null,
      isLocalhost: false,
      warning: null,
      error: `Invalid URL "${trimmed}". Expected http://127.0.0.1:11434.`,
    };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return {
      valid: false,
      normalizedUrl: null,
      isLocalhost: false,
      warning: null,
      error: `Unsupported protocol "${parsed.protocol}". Only http: and https: are allowed.`,
    };
  }

  const normalizedUrl = parsed.origin + parsed.pathname.replace(/\/+$/, "");
  const isLocalhost = LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase());
  const warning = isLocalhost
    ? null
    : `Ollama URL points to non-local host "${parsed.hostname}". Prompts and checks will leave this computer.`;

  return {
    valid: true,
    normalizedUrl,
    isLocalhost,
    warning,
    error: null,
  };
}
