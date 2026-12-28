import { KvCacheType } from "./kv-cache";
import { NormalizedMachine } from "./machine";

export type EnvFormat = "bash" | "powershell" | "launchctl" | "systemd";

export interface OllamaEnvOptions {
  format?: EnvFormat;
  kvCacheType?: KvCacheType;
  flashAttention?: boolean;
  numParallel?: number;
  maxLoadedModels?: number;
}

export interface OllamaEnvResult {
  format: EnvFormat;
  variables: Record<string, string>;
  snippet: string;
  restartHint: string;
}

const VALID_KV = new Set<KvCacheType>(["f16", "q8_0", "q4_0"]);

/**
 * Generates safe, copy-ready Ollama daemon environment variables tuned for the user's hardware.
 */
export function buildOllamaEnvConfig(
  machine: NormalizedMachine,
  options: OllamaEnvOptions = {}
): OllamaEnvResult {
  const tightMemory = machine.usableMemoryBytes < 18_000_000_000;
  const kv: KvCacheType =
    options.kvCacheType && VALID_KV.has(options.kvCacheType)
      ? options.kvCacheType
      : tightMemory
        ? "q8_0"
        : "f16";
  const flash = options.flashAttention ?? true;
  const numParallel = Math.max(1, Math.min(4, Math.floor(options.numParallel ?? (tightMemory ? 1 : 2))));
  const maxLoaded = Math.max(1, Math.min(3, Math.floor(options.maxLoadedModels ?? (tightMemory ? 1 : 2))));

  const format: EnvFormat =
    options.format ??
    (machine.os === "windows" ? "powershell" : machine.os === "macos" ? "launchctl" : "systemd");

  const variables: Record<string, string> = {
    OLLAMA_FLASH_ATTENTION: flash ? "1" : "0",
    OLLAMA_KV_CACHE_TYPE: kv,
    OLLAMA_NUM_PARALLEL: String(numParallel),
    OLLAMA_MAX_LOADED_MODELS: String(maxLoaded),
  };

  let snippet: string;
  let restartHint: string;

  if (format === "bash") {
    snippet = Object.entries(variables)
      .map(([k, v]) => `export ${k}="${v}"`)
      .join("\n");
    restartHint = "Run in your shell before starting 'ollama serve', or add to ~/.zshrc or ~/.bashrc.";
  } else if (format === "powershell") {
    snippet = Object.entries(variables)
      .map(([k, v]) => `[Environment]::SetEnvironmentVariable("${k}", "${v}", "User")`)
      .join("\n");
    restartHint = "Quit the Ollama tray app and relaunch Ollama so Windows picks up the new user variables.";
  } else if (format === "launchctl") {
    snippet = Object.entries(variables)
      .map(([k, v]) => `launchctl setenv ${k} ${v}`)
      .join("\n");
    restartHint = "Quit and reopen the Ollama macOS app after running these launchctl commands.";
  } else {
    const envLines = Object.entries(variables)
      .map(([k, v]) => `Environment="${k}=${v}"`)
      .join("\n");
    snippet = `[Service]\n${envLines}`;
    restartHint = "Save with 'sudo systemctl edit ollama.service', then run 'sudo systemctl restart ollama'.";
  }

  return { format, variables, snippet, restartHint };
}
