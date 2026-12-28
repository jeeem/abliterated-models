import { NormalizedMachine, formatGb } from "./machine";
import { redactSensitiveText } from "./redact";

export interface ReportModelAudit {
  name: string;
  hasTools: boolean;
  hasLateSystemBug: boolean;
  contextLength: number | null;
}

export interface SetupReportInput {
  extensionVersion: string;
  machine: NormalizedMachine;
  ollamaRunning: boolean;
  ollamaVersion: string | null;
  ollamaExtensionInstalled: boolean;
  defaultContextTokens: number;
  preferFastMode: boolean;
  installedModels: ReportModelAudit[];
  lastCheckSummary: string | null;
}

/**
 * Formats an anonymized Markdown diagnostic report safe to paste into GitHub issues.
 * Contains no file paths, usernames, hostnames, or API keys.
 */
export function formatSetupReport(input: SetupReportInput): string {
  const lines: string[] = [
    "## Abliterated Models Setup Report",
    "",
    `- Extension version: ${input.extensionVersion}`,
    `- OS / Arch: ${input.machine.os} / ${input.machine.arch}`,
    `- Total RAM: ${formatGb(input.machine.totalRamBytes)}`,
    `- Usable memory: ${formatGb(input.machine.usableMemoryBytes)} (${input.machine.usableMemorySource})`,
    `- Free disk: ${formatGb(input.machine.freeDiskBytes)}`,
    `- GPU: ${input.machine.gpu.vendor} (${input.machine.gpu.unifiedMemory ? "unified memory" : input.machine.gpu.vramBytes ? formatGb(input.machine.gpu.vramBytes) + " VRAM" : "no dedicated VRAM"})`,
    `- Ollama running: ${input.ollamaRunning ? "yes" : "no"}${input.ollamaVersion ? ` (v${input.ollamaVersion})` : ""}`,
    `- Ollama.ollama VS Code extension installed: ${input.ollamaExtensionInstalled ? "yes" : "no"}`,
    `- Default context target: ${input.defaultContextTokens}`,
    `- Fast coding mode (thinking off): ${input.preferFastMode ? "on" : "off"}`,
  ];

  if (input.installedModels.length > 0) {
    lines.push("", "### Installed Ollama models");
    for (const m of input.installedModels) {
      const ctx = m.contextLength ? `${m.contextLength}` : "unknown";
      lines.push(
        `- ${m.name}: tools=${m.hasTools ? "yes" : "no"}, late_system_bug=${m.hasLateSystemBug ? "yes" : "no"}, context=${ctx}`
      );
    }
  } else {
    lines.push("", "### Installed Ollama models", "- None detected");
  }

  if (input.lastCheckSummary) {
    lines.push("", "### Last check result", `- ${input.lastCheckSummary}`);
  }

  return redactSensitiveText(lines.join("\n"));
}
