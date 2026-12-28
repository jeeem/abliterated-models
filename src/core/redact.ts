/**
 * Redacts local usernames, home paths, non-loopback IPv4 addresses, and common API tokens
 * from diagnostic strings before copying to the clipboard. Idempotent.
 */
export function redactSensitiveText(input: string): string {
  if (!input) return "";
  let out = input;

  // macOS & Linux home directories
  out = out.replace(/\/Users\/[^/\s"']+/g, "/Users/<redacted>");
  out = out.replace(/\/home\/[^/\s"']+/g, "/home/<redacted>");

  // Windows home directories
  out = out.replace(/[A-Za-z]:\\Users\\[^\\\s"']+/g, "C:\\Users\\<redacted>");

  // Bearer tokens & common API key prefixes (sk-, hf_, ghp_, xoxb-)
  out = out.replace(/Bearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, "Bearer <redacted>");
  out = out.replace(/\b(?:sk|hf|ghp|gho|xoxb|xoxp)[_-][A-Za-z0-9_-]{8,}\b/g, "<redacted-token>");

  // Non-loopback IPv4 addresses (preserve 127.0.0.1 and 0.0.0.0)
  out = out.replace(/\b(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})\b/g, (ip) => {
    if (ip === "127.0.0.1" || ip === "0.0.0.0") return ip;
    const parts = ip.split(".").map(Number);
    if (parts.some((p) => p > 255)) return ip;
    return "<redacted-ip>";
  });

  return out;
}
