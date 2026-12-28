import { buildModelfile } from "./modelfile";
import { ModelEntry } from "./schema";
import { sanitizeOllamaTag } from "./tag-sanitize";
import { validateOllamaBaseUrl } from "./url-guard";

export interface OfflineSetupBundleOptions {
  targetContext: number;
  os: "macos" | "windows" | "linux";
  ollamaBaseUrl?: string;
}

export function buildOfflineSetupScript(
  model: ModelEntry,
  options: OfflineSetupBundleOptions
): string {
  const tagCheck = sanitizeOllamaTag(model.ollamaTag);
  const aliasCheck = sanitizeOllamaTag(model.contextAlias);
  if (!tagCheck.valid) {
    throw new Error(`Invalid model tag: ${tagCheck.reason}`);
  }
  if (!aliasCheck.valid) {
    throw new Error(`Invalid context alias: ${aliasCheck.reason}`);
  }

  const baseUrlCheck = validateOllamaBaseUrl(options.ollamaBaseUrl ?? "http://127.0.0.1:11434");
  const baseUrl = baseUrlCheck.valid ? baseUrlCheck.normalizedUrl : "http://127.0.0.1:11434";
  const modelfile = buildModelfile(model, {
    numCtx: options.targetContext,
    systemPromptPreset: "concise-coder",
  }).trimEnd();

  if (options.os === "windows") {
    return (
      [
        "# Abliterated Models offline setup script (PowerShell)",
        '$ErrorActionPreference = "Stop"',
        `$env:OLLAMA_HOST = "${baseUrl}"`,
        `Write-Host "1/3 Pulling ${tagCheck.sanitized}..."`,
        `ollama pull "${tagCheck.sanitized}"`,
        '$tmpFile = Join-Path $env:TEMP "abliterated-Modelfile"',
        "@'",
        modelfile,
        "'@ | Set-Content -Path $tmpFile -Encoding UTF8",
        `Write-Host "2/3 Creating ${aliasCheck.sanitized}..."`,
        `ollama create "${aliasCheck.sanitized}" -f $tmpFile`,
        "Remove-Item -Path $tmpFile -Force -ErrorAction SilentlyContinue",
        'Write-Host "3/3 Verifying Ollama local server..."',
        `Invoke-RestMethod -Uri "${baseUrl}/api/tags" | Out-Null`,
        `Write-Host "Ready: ${aliasCheck.sanitized}"`,
      ].join("\n") + "\n"
    );
  }

  return (
    [
      "#!/usr/bin/env bash",
      "# Abliterated Models offline setup script (bash)",
      "set -euo pipefail",
      `export OLLAMA_HOST="${baseUrl}"`,
      `echo "1/3 Pulling ${tagCheck.sanitized}..."`,
      `ollama pull "${tagCheck.sanitized}"`,
      'TMP_MODELFILE="$(mktemp)"',
      "trap 'rm -f \"$TMP_MODELFILE\"' EXIT",
      "cat <<'EOF' > \"$TMP_MODELFILE\"",
      modelfile,
      "EOF",
      `echo "2/3 Creating ${aliasCheck.sanitized}..."`,
      `ollama create "${aliasCheck.sanitized}" -f "$TMP_MODELFILE"`,
      'echo "3/3 Verifying Ollama local server..."',
      `curl -fsS "${baseUrl}/api/tags" > /dev/null`,
      `echo "Ready: ${aliasCheck.sanitized}"`,
    ].join("\n") + "\n"
  );
}
