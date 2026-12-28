export interface RemoteEnvHint {
  isRemote: boolean;
  remoteType: string | null;
  hint: string | null;
}

export function detectRemoteEnvironmentHint(
  remoteName: string | undefined,
  ollamaBaseUrl: string
): RemoteEnvHint {
  if (!remoteName) {
    return { isRemote: false, remoteType: null, hint: null };
  }

  const pointsToLoopback = /127\.0\.0\.1|localhost|::1/i.test(ollamaBaseUrl);
  if (!pointsToLoopback) {
    return { isRemote: true, remoteType: remoteName, hint: null };
  }

  if (remoteName === "wsl") {
    return {
      isRemote: true,
      remoteType: "wsl",
      hint: "Running in WSL with localhost Ollama. Make sure Ollama is reachable from WSL or enable mirrored networking.",
    };
  }
  if (remoteName === "ssh-remote") {
    return {
      isRemote: true,
      remoteType: "ssh-remote",
      hint: "Running over SSH remote with localhost Ollama. Forward port 11434 (ssh -L 11434:127.0.0.1:11434) or run Ollama on the remote host.",
    };
  }
  if (remoteName === "dev-container" || remoteName === "attached-container") {
    return {
      isRemote: true,
      remoteType: remoteName,
      hint: "Running inside a container with localhost Ollama. Try setting ollamaBaseUrl to http://host.docker.internal:11434.",
    };
  }

  return {
    isRemote: true,
    remoteType: remoteName,
    hint: `Running in remote environment (${remoteName}). Ensure Ollama is reachable at ${ollamaBaseUrl}.`,
  };
}
