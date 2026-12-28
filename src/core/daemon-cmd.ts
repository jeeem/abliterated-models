export interface OllamaStartGuide {
  os: "macos" | "windows" | "linux";
  primaryCommand: string;
  serviceCommand: string;
  portCheckCommand: string;
  defaultLogPath: string;
  summary: string;
}

export function getOllamaStartGuide(os: "macos" | "windows" | "linux"): OllamaStartGuide {
  if (os === "macos") {
    return {
      os,
      primaryCommand: "open -a Ollama",
      serviceCommand: "brew services start ollama",
      portCheckCommand: "lsof -i :11434",
      defaultLogPath: "~/.ollama/logs/server.log",
      summary: "Launch Ollama.app or run brew services start ollama in Terminal.",
    };
  }
  if (os === "windows") {
    return {
      os,
      primaryCommand: "ollama serve",
      serviceCommand: "Start-Process ollama -ArgumentList 'serve'",
      portCheckCommand: "netstat -ano | findstr :11434",
      defaultLogPath: "%LOCALAPPDATA%\\Ollama\\server.log",
      summary: "Open Ollama from the Start Menu or run ollama serve in PowerShell.",
    };
  }
  return {
    os: "linux",
    primaryCommand: "systemctl --user start ollama || ollama serve",
    serviceCommand: "sudo systemctl start ollama",
    portCheckCommand: "ss -ltnp | grep 11434",
    defaultLogPath: "journalctl -u ollama -n 50",
    summary: "Start the Ollama systemd service or run ollama serve in a terminal.",
  };
}
