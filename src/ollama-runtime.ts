import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { promisify } from "node:util";
import {
  FoundOllamaInstall,
  HostOs,
  installConfirmMessage,
  isAllowedOllamaDownloadUrl,
  linuxExtractCommands,
  ollamaAppCandidates,
  ollamaBinaryCandidates,
  parseSha256SumFile,
  pickReleaseAsset,
  planOllamaBootstrap,
  releaseAssetUrl,
  releaseChecksumUrl,
} from "./core/ollama-bootstrap";
import { validateOllamaBaseUrl } from "./core/url-guard";
import { OllamaClient } from "./ollama";

const execFileAsync = promisify(execFile);

export interface RuntimeProgress {
  status: string;
  label: string;
  percent?: number;
}

export interface EnsureOllamaOptions {
  baseUrl: string;
  runtimeDir: string;
  allowInstall: boolean;
  confirmInstall?: () => Promise<boolean>;
  onProgress?: (progress: RuntimeProgress) => void;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  waitMs?: number;
}

export interface EnsureOllamaResult {
  ok: boolean;
  action: "use" | "start" | "install" | "blocked-remote" | "cancelled";
  error?: string;
}

export function currentHostOs(): HostOs {
  if (process.platform === "darwin") return "macos";
  if (process.platform === "win32") return "windows";
  return "linux";
}

export async function probeOllamaApi(baseUrl: string, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  try {
    const client = new OllamaClient(baseUrl, fetchImpl);
    await client.getVersion();
    return true;
  } catch {
    return false;
  }
}

export function findInstalledOllama(runtimeDir: string): FoundOllamaInstall {
  const osName = currentHostOs();
  const homeDir = os.homedir();
  const env = process.env as Record<string, string | undefined>;
  const extraDirs = [runtimeDir, path.join(runtimeDir, "bin")];
  const binaryPath =
    ollamaBinaryCandidates(osName, homeDir, env, extraDirs).find((candidate) => fileExists(candidate)) ??
    findOnPath(osName);
  const appPath = ollamaAppCandidates(osName, homeDir, env).find((candidate) => fileExists(candidate)) ?? null;
  return { binaryPath, appPath };
}

export async function ensureOllamaReady(options: EnsureOllamaOptions): Promise<EnsureOllamaResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const urlCheck = validateOllamaBaseUrl(options.baseUrl);
  const isLocalUrl = Boolean(urlCheck.valid && urlCheck.isLocalhost);
  const report = (status: string, percent?: number) => {
    options.onProgress?.({ status, label: status, percent });
  };

  throwIfAborted(options.signal);
  report("Checking local runtime...");

  const apiReachable = await probeOllamaApi(options.baseUrl, fetchImpl);
  const found = findInstalledOllama(options.runtimeDir);
  const installed = Boolean(found.binaryPath || found.appPath);
  const plan = planOllamaBootstrap({ apiReachable, installed, isLocalUrl });

  if (plan.action === "use") {
    return { ok: true, action: "use" };
  }
  if (plan.action === "blocked-remote") {
    return { ok: false, action: "blocked-remote", error: plan.summary };
  }

  if (plan.action === "start" || installed) {
    report("Starting Ollama...");
    try {
      await startInstalledOllama(found, options.runtimeDir);
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      return {
        ok: false,
        action: "start",
        error: `Ollama is installed but did not start (${detail}). Open the Ollama app, then retry.`,
      };
    }
    if (await waitUntilReady(options.baseUrl, fetchImpl, options.signal, report, options.waitMs)) {
      return { ok: true, action: "start" };
    }
    return {
      ok: false,
      action: "start",
      error: "Ollama is installed but did not start. Open the Ollama app, then retry.",
    };
  }

  if (!options.allowInstall) {
    return {
      ok: false,
      action: "install",
      error: "Ollama is not running. Use 1-Click Install & Start in the sidebar.",
    };
  }

  const confirmed = options.confirmInstall ? await options.confirmInstall() : true;
  if (!confirmed) {
    return { ok: false, action: "cancelled", error: "Ollama install cancelled." };
  }

  try {
    report("Downloading Ollama...");
    await installOfficialOllama(options, fetchImpl, report);
    report("Starting Ollama...");
    const afterInstall = findInstalledOllama(options.runtimeDir);
    await startInstalledOllama(afterInstall, options.runtimeDir);
    if (await waitUntilReady(options.baseUrl, fetchImpl, options.signal, report, options.waitMs)) {
      return { ok: true, action: "install" };
    }
    return {
      ok: false,
      action: "install",
      error: "Ollama installed, but the local server did not become ready. Open Ollama, then retry.",
    };
  } catch (err) {
    if (options.signal?.aborted || (err instanceof Error && err.name === "AbortError")) {
      return { ok: false, action: "cancelled", error: "Ollama install cancelled." };
    }
    const detail = err instanceof Error ? err.message : String(err);
    return { ok: false, action: "install", error: detail };
  }
}

export function confirmInstallPrompt(): string {
  return installConfirmMessage(currentHostOs(), os.arch());
}

async function installOfficialOllama(
  options: EnsureOllamaOptions,
  fetchImpl: typeof fetch,
  report: (status: string, percent?: number) => void
): Promise<void> {
  const osName = currentHostOs();
  const asset = pickReleaseAsset(osName, os.arch());
  fs.mkdirSync(options.runtimeDir, { recursive: true });
  const downloadDir = path.join(options.runtimeDir, "downloads");
  fs.mkdirSync(downloadDir, { recursive: true });

  const checksumText = await downloadText(releaseChecksumUrl(), fetchImpl, options.signal);
  const hashes = parseSha256SumFile(checksumText);
  const expected = hashes.get(asset.fileName);
  if (!expected) {
    throw new Error(`Official Ollama checksum list is missing ${asset.fileName}.`);
  }

  const archivePath = path.join(downloadDir, asset.fileName);
  await downloadFile(releaseAssetUrl(asset.fileName), archivePath, fetchImpl, options.signal, (percent) => {
    report(`Downloading Ollama... ${percent}%`, percent);
  });

  const actual = await sha256File(archivePath);
  if (actual !== expected) {
    fs.rmSync(archivePath, { force: true });
    throw new Error("Downloaded Ollama file failed SHA-256 verification.");
  }

  report("Installing Ollama...");
  if (osName === "macos") {
    await installMacApp(archivePath);
  } else if (osName === "windows" && asset.kind === "exe") {
    await execFileAsync(archivePath, ["/VERYSILENT", "/NORESTART", "/SUPPRESSMSGBOXES", "/SP-"], {
      timeout: 15 * 60 * 1000,
    });
  } else if (osName === "windows") {
    await extractZip(archivePath, options.runtimeDir);
  } else {
    await extractLinuxArchive(archivePath, options.runtimeDir);
  }

  fs.rmSync(archivePath, { force: true });
}

async function installMacApp(zipPath: string): Promise<void> {
  const extractDir = fs.mkdtempSync(path.join(os.tmpdir(), "ollama-mac-"));
  try {
    await execFileAsync("ditto", ["-x", "-k", zipPath, extractDir], { timeout: 5 * 60 * 1000 });
    const appSrc = findFileNamed(extractDir, "Ollama.app");
    if (!appSrc) {
      throw new Error("The Ollama Mac download did not contain Ollama.app.");
    }
    const destRoot = path.join(os.homedir(), "Applications");
    fs.mkdirSync(destRoot, { recursive: true });
    const destApp = path.join(destRoot, "Ollama.app");
    fs.rmSync(destApp, { recursive: true, force: true });
    await execFileAsync("ditto", [appSrc, destApp], { timeout: 5 * 60 * 1000 });
    await execFileAsync("xattr", ["-dr", "com.apple.quarantine", destApp]).catch(() => undefined);
  } finally {
    fs.rmSync(extractDir, { recursive: true, force: true });
  }
}

async function extractZip(archivePath: string, destDir: string): Promise<void> {
  fs.mkdirSync(destDir, { recursive: true });
  await execFileAsync("tar", ["-xf", archivePath, "-C", destDir], { timeout: 10 * 60 * 1000 });
}

async function extractLinuxArchive(archivePath: string, destDir: string): Promise<void> {
  fs.mkdirSync(destDir, { recursive: true });
  let lastError = "Could not extract the Ollama Linux archive.";
  for (const command of linuxExtractCommands(archivePath, destDir)) {
    try {
      await execFileAsync(command[0]!, command.slice(1), { timeout: 10 * 60 * 1000 });
      return;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }
  throw new Error(
    `${lastError} Install zstd support for tar, or install Ollama from https://ollama.com and retry.`
  );
}

async function startInstalledOllama(found: FoundOllamaInstall, runtimeDir: string): Promise<void> {
  const osName = currentHostOs();
  if (osName === "macos" && found.appPath) {
    await execFileAsync("open", ["-a", found.appPath]).catch(() => undefined);
    return;
  }
  if (osName === "windows" && found.appPath) {
    spawnDetached(found.appPath, []);
    return;
  }
  if (osName === "linux") {
    const systemctlUser = await runQuiet("systemctl", ["--user", "start", "ollama"]);
    if (systemctlUser) return;
  }

  const binary =
    found.binaryPath ??
    ollamaBinaryCandidates(osName, os.homedir(), process.env as Record<string, string | undefined>, [
      runtimeDir,
      path.join(runtimeDir, "bin"),
    ]).find((candidate) => fileExists(candidate)) ??
    null;
  if (!binary) {
    throw new Error("Could not find an Ollama binary to start.");
  }
  spawnDetached(binary, ["serve"]);
}

async function waitUntilReady(
  baseUrl: string,
  fetchImpl: typeof fetch,
  signal: AbortSignal | undefined,
  report: (status: string, percent?: number) => void,
  waitMs = 60_000
): Promise<boolean> {
  const deadline = Date.now() + waitMs;
  while (Date.now() < deadline) {
    throwIfAborted(signal);
    if (await probeOllamaApi(baseUrl, fetchImpl)) return true;
    report("Waiting for Ollama...");
    await sleep(500, signal);
  }
  return false;
}

async function downloadText(url: string, fetchImpl: typeof fetch, signal?: AbortSignal): Promise<string> {
  const response = await fetchAllowed(url, fetchImpl, signal);
  return response.text();
}

async function downloadFile(
  url: string,
  destPath: string,
  fetchImpl: typeof fetch,
  signal: AbortSignal | undefined,
  onPercent: (percent: number) => void
): Promise<void> {
  const response = await fetchAllowed(url, fetchImpl, signal);
  if (!response.body) {
    throw new Error("Ollama download returned an empty body.");
  }
  const total = Number(response.headers.get("content-length") || "0");
  const tmpPath = `${destPath}.part`;
  const file = fs.createWriteStream(tmpPath);
  const reader = response.body.getReader();
  let received = 0;
  try {
    while (true) {
      throwIfAborted(signal);
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      received += value.byteLength;
      if (!file.write(Buffer.from(value))) {
        await new Promise<void>((resolve) => file.once("drain", resolve));
      }
      if (total > 0) {
        onPercent(Math.max(1, Math.min(99, Math.round((received / total) * 100))));
      }
    }
  } finally {
    reader.releaseLock();
    await new Promise<void>((resolve, reject) => {
      file.end(() => resolve());
      file.on("error", reject);
    });
  }
  fs.renameSync(tmpPath, destPath);
}

async function fetchAllowed(url: string, fetchImpl: typeof fetch, signal?: AbortSignal): Promise<Response> {
  if (!isAllowedOllamaDownloadUrl(url)) {
    throw new Error(`Refusing to download Ollama from ${url}.`);
  }
  const response = await fetchImpl(url, { redirect: "follow", signal });
  if (!isAllowedOllamaDownloadUrl(response.url || url)) {
    throw new Error(`Ollama download redirected to a blocked host: ${response.url}`);
  }
  if (!response.ok) {
    throw new Error(`Ollama download failed with HTTP ${response.status}.`);
  }
  return response;
}

async function sha256File(filePath: string): Promise<string> {
  const hash = createHash("sha256");
  const stream = fs.createReadStream(filePath);
  for await (const chunk of stream) {
    hash.update(chunk as Buffer);
  }
  return hash.digest("hex");
}

function spawnDetached(command: string, args: string[]): void {
  const child = spawn(command, args, {
    detached: true,
    stdio: "ignore",
    windowsHide: true,
  });
  child.unref();
}

function findOnPath(osName: HostOs): string | null {
  const names = osName === "windows" ? ["ollama.exe", "ollama"] : ["ollama"];
  const pathValue = process.env.PATH || "";
  const parts = pathValue.split(path.delimiter);
  for (const dir of parts) {
    for (const name of names) {
      const candidate = path.join(dir, name);
      if (fileExists(candidate)) return candidate;
    }
  }
  return null;
}

function findFileNamed(root: string, fileName: string): string | null {
  const stack = [root];
  while (stack.length > 0) {
    const current = stack.pop()!;
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      if (entry.name === fileName) return full;
      if (entry.isDirectory()) stack.push(full);
    }
  }
  return null;
}

function fileExists(filePath: string): boolean {
  try {
    fs.accessSync(filePath, fs.constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

async function runQuiet(command: string, args: string[]): Promise<boolean> {
  try {
    await execFileAsync(command, args, { timeout: 8000 });
    return true;
  } catch {
    return false;
  }
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    const err = new Error("Aborted");
    err.name = "AbortError";
    throw err;
  }
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        const err = new Error("Aborted");
        err.name = "AbortError";
        reject(err);
      },
      { once: true }
    );
  });
}
