import { ModelEntry } from "./schema";

export type TargetOs = "macos" | "windows" | "linux";

export interface ChecksumVerifyResult {
  validFormat: boolean;
  matches: boolean;
  expected: string;
  actual: string;
  message: string;
}

const HEX64_RE = /^[a-f0-9]{64}$/;

export function verifySha256Match(expected: string, actual: string): ChecksumVerifyResult {
  const exp = (expected ?? "").trim().toLowerCase();
  const act = (actual ?? "").trim().toLowerCase();

  if (!HEX64_RE.test(exp) || !HEX64_RE.test(act)) {
    return {
      validFormat: false,
      matches: false,
      expected: exp,
      actual: act,
      message: "Invalid SHA-256 digest format. Expected 64 lowercase hexadecimal characters.",
    };
  }

  const matches = exp === act;
  return {
    validFormat: true,
    matches,
    expected: exp,
    actual: act,
    message: matches
      ? "SHA-256 checksum matches the pinned catalog digest."
      : "SHA-256 mismatch! Do not load this GGUF file until you re-download from the official source.",
  };
}

/**
 * Generates an OS-native command to verify a downloaded GGUF file against the catalog's pinned SHA-256.
 */
export function buildChecksumVerifyCommand(model: ModelEntry, os: TargetOs): string {
  const file = model.hfFile.replace(/[^a-zA-Z0-9._-]/g, "");
  const sha = model.sha256.trim().toLowerCase();

  if (os === "windows") {
    return `(Get-FileHash -Algorithm SHA256 ".${file}").Hash.ToLower() -eq "${sha}"`;
  }
  if (os === "macos") {
    return `echo "${sha}  ${file}" | shasum -a 256 -c -`;
  }
  return `echo "${sha}  ${file}" | sha256sum -c -`;
}
