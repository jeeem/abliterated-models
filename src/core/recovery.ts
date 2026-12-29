export type RecoveryAction = "retry" | "open-ollama" | "copy-cli" | "downgrade-context" | "none";

export interface RecoveryHint {
  title: string;
  explanation: string;
  action: RecoveryAction;
  actionLabel: string;
}

export function getRecoveryHint(code: string, detail: string = ""): RecoveryHint {
  const lower = detail.toLowerCase();

  if (code === "UNREACHABLE") {
    return {
      title: "Local runtime is not ready",
      explanation: "Retry 1-Click Install & Start. The extension will start or install Ollama if needed.",
      action: "retry",
      actionLabel: "Retry",
    };
  }

  if (code === "DISK_FULL" || /no space left|disk full|enospc/i.test(lower)) {
    return {
      title: "Not enough free disk space",
      explanation: "Free at least 10 GB on your drive or pick the smaller 4B model, then retry.",
      action: "retry",
      actionLabel: "Retry",
    };
  }

  if (code === "STREAM_INCOMPLETE") {
    return {
      title: "Download stopped early",
      explanation: "Ollama can resume partial downloads. Retry, or copy the CLI command if a proxy blocked the stream.",
      action: "retry",
      actionLabel: "Resume download",
    };
  }

  if (/redirect target not allowed|tls|certificate|proxy/i.test(lower)) {
    return {
      title: "Network or proxy blocked Ollama pull",
      explanation: "Copy the CLI command to pull from your terminal with your system proxy settings.",
      action: "copy-cli",
      actionLabel: "Copy CLI command",
    };
  }

  if (/out of memory|unable to load model|context/i.test(lower)) {
    return {
      title: "Model ran out of memory at this context size",
      explanation: "Try stepping down to 16K or 8K context in Advanced settings.",
      action: "downgrade-context",
      actionLabel: "Use smaller context",
    };
  }

  return {
    title: "Setup hit an error",
    explanation: detail || "Check that Ollama is running and try again.",
    action: "retry",
    actionLabel: "Fix & Retry",
  };
}
