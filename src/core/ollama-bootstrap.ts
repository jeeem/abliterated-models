export type HostOs = "macos" | "windows" | "linux";

export type BootstrapAction = "use" | "start" | "install" | "blocked-remote";

export interface BootstrapPlanInput {
  apiReachable: boolean;
  installed: boolean;
  isLocalUrl: boolean;
}

export interface BootstrapPlan {
  action: BootstrapAction;
  summary: string;
}

export interface OllamaReleaseAsset {
  fileName: string;
  kind: "zip" | "exe" | "tar.zst";
  sizeHint: string;
}

export interface FoundOllamaInstall {
  binaryPath: string | null;
  appPath: string | null;
}

const RELEASE_BASE = "https://github.com/ollama/ollama/releases/latest/download";

const ALLOWED_DOWNLOAD_HOSTS = new Set([
  "github.com",
  "objects.githubusercontent.com",
  "release-assets.githubusercontent.com",
  "github-releases.githubusercontent.com",
]);

export function planOllamaBootstrap(input: BootstrapPlanInput): BootstrapPlan {
  if (!input.isLocalUrl) {
    return {
      action: input.apiReachable ? "use" : "blocked-remote",
      summary: input.apiReachable
        ? "Using the configured Ollama server."
        : "The configured Ollama URL is not reachable. Start that server, or switch back to the local default.",
    };
  }
  if (input.apiReachable) {
    return { action: "use", summary: "Using the Ollama server already running on this computer." };
  }
  if (input.installed) {
    return { action: "start", summary: "Ollama is installed. Starting it now." };
  }
  return {
    action: "install",
    summary: "Ollama is missing. Install the official Ollama runtime, then continue.",
  };
}

export function ollamaBinaryCandidates(
  os: HostOs,
  homeDir: string,
  env: Record<string, string | undefined> = {},
  extraDirs: string[] = []
): string[] {
  const extras = extraDirs.filter(Boolean);
  if (os === "macos") {
    return uniquePaths([
      ...extras.map((dir) => joinPath(dir, "ollama")),
      "/usr/local/bin/ollama",
      "/opt/homebrew/bin/ollama",
      joinPath(homeDir, ".local/bin/ollama"),
      "/Applications/Ollama.app/Contents/Resources/ollama",
      joinPath(homeDir, "Applications/Ollama.app/Contents/Resources/ollama"),
    ]);
  }
  if (os === "windows") {
    const localAppData = env.LOCALAPPDATA || joinPath(homeDir, "AppData/Local");
    const programFiles = env.ProgramFiles || "C:\\Program Files";
    return uniquePaths([
      ...extras.map((dir) => joinPath(dir, "ollama.exe")),
      joinPath(localAppData, "Programs/Ollama/ollama.exe"),
      joinPath(localAppData, "Programs/Ollama/Ollama.exe"),
      joinPath(programFiles, "Ollama/ollama.exe"),
      joinPath(homeDir, "AppData/Local/Programs/Ollama/ollama.exe"),
    ]);
  }
  return uniquePaths([
    ...extras.map((dir) => joinPath(dir, "bin/ollama")),
    ...extras.map((dir) => joinPath(dir, "ollama")),
    "/usr/local/bin/ollama",
    "/usr/bin/ollama",
    joinPath(homeDir, ".local/bin/ollama"),
    joinPath(homeDir, ".local/share/ollama/bin/ollama"),
  ]);
}

export function ollamaAppCandidates(os: HostOs, homeDir: string, env: Record<string, string | undefined> = {}): string[] {
  if (os === "macos") {
    return uniquePaths(["/Applications/Ollama.app", joinPath(homeDir, "Applications/Ollama.app")]);
  }
  if (os === "windows") {
    const localAppData = env.LOCALAPPDATA || joinPath(homeDir, "AppData/Local");
    return uniquePaths([
      joinPath(localAppData, "Programs/Ollama/ollama app.exe"),
      joinPath(localAppData, "Programs/Ollama/Ollama.exe"),
    ]);
  }
  return [];
}

export function pickReleaseAsset(os: HostOs, arch: string): OllamaReleaseAsset {
  const normalizedArch = arch === "arm64" || arch === "aarch64" ? "arm64" : "x64";
  if (os === "macos") {
    return { fileName: "Ollama-darwin.zip", kind: "zip", sizeHint: "about 230 MB" };
  }
  if (os === "windows") {
    if (normalizedArch === "arm64") {
      return { fileName: "ollama-windows-arm64.zip", kind: "zip", sizeHint: "about 450 MB" };
    }
    return { fileName: "OllamaSetup.exe", kind: "exe", sizeHint: "about 2 GB" };
  }
  if (normalizedArch === "arm64") {
    return { fileName: "ollama-linux-arm64.tar.zst", kind: "tar.zst", sizeHint: "about 1.7 GB" };
  }
  return { fileName: "ollama-linux-amd64.tar.zst", kind: "tar.zst", sizeHint: "about 1.7 GB" };
}

export function releaseAssetUrl(fileName: string): string {
  return `${RELEASE_BASE}/${fileName}`;
}

export function releaseChecksumUrl(): string {
  return `${RELEASE_BASE}/sha256sum.txt`;
}

export function isAllowedOllamaDownloadUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (ALLOWED_DOWNLOAD_HOSTS.has(host)) return true;
    return host.endsWith(".githubusercontent.com");
  } catch {
    return false;
  }
}

export function parseSha256SumFile(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const match = trimmed.match(/^([a-fA-F0-9]{64})\s+\*?\.?\/?(.+)$/);
    if (!match) continue;
    const hash = match[1]!.toLowerCase();
    const name = match[2]!.trim().replace(/^\.\//, "");
    out.set(name, hash);
  }
  return out;
}

export function installConfirmMessage(os: HostOs, arch: string): string {
  const asset = pickReleaseAsset(os, arch);
  return (
    `This computer needs the free Ollama runtime before the coding model can download. ` +
    `The extension will download official Ollama from GitHub (${asset.sizeHint}), verify its SHA-256 hash, install it, and then continue. Continue?`
  );
}

export function linuxExtractCommands(archivePath: string, destDir: string): string[][] {
  return [
    ["tar", "--zstd", "-xf", archivePath, "-C", destDir],
    ["tar", "-xf", archivePath, "-C", destDir],
  ];
}

function joinPath(left: string, right: string): string {
  const sep = left.includes("\\") && !left.includes("/") ? "\\" : "/";
  return `${left.replace(/[\\/]+$/, "")}${sep}${right.replace(/^[\\/]+/, "")}`;
}

function uniquePaths(paths: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of paths) {
    const key = item.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}
