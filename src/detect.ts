import { execFile } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import { promisify } from "node:util";
import { GpuInfo, RawSystemInfo } from "./core/schema";

const execFileAsync = promisify(execFile);

async function runCommand(cmd: string, args: string[], timeoutMs: number = 3000): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync(cmd, args, { timeout: timeoutMs });
    return stdout.trim();
  } catch {
    return null;
  }
}

function detectFreeDiskBytes(): number {
  try {
    const targetPath = os.homedir() || "/";
    const stats = fs.statfsSync(targetPath);
    return Number(stats.bavail) * Number(stats.bsize);
  } catch {
    return 0;
  }
}

async function detectMacGpu(totalRamBytes: number): Promise<GpuInfo> {
  const brand = (await runCommand("sysctl", ["-n", "machdep.cpu.brand_string"])) ?? "";
  if (/apple/i.test(brand) || os.arch() === "arm64") {
    return {
      vendor: "apple",
      name: brand || "Apple Silicon",
      vramBytes: totalRamBytes,
      unifiedMemory: true,
    };
  }
  const sp = await runCommand("system_profiler", ["SPDisplaysDataType", "-json"]);
  if (sp) {
    try {
      const parsed = JSON.parse(sp) as { SPDisplaysDataType?: Array<Record<string, string>> };
      const first = parsed.SPDisplaysDataType?.[0];
      if (first) {
        const name = first.sppci_model ?? "Mac GPU";
        const vendor = /amd|radeon/i.test(name)
          ? "amd"
          : /nvidia/i.test(name)
            ? "nvidia"
            : /intel/i.test(name)
              ? "intel"
              : "none";
        return { vendor, name, vramBytes: null, unifiedMemory: false };
      }
    } catch {
      // Fall through to safe default.
    }
  }
  return { vendor: "none", name: "Integrated or unknown GPU", vramBytes: null, unifiedMemory: false };
}

async function detectLinuxGpu(): Promise<GpuInfo> {
  const nvidia = await runCommand("nvidia-smi", [
    "--query-gpu=name,memory.total",
    "--format=csv,noheader,nounits",
  ]);
  if (nvidia) {
    const firstLine = nvidia.split("\n")[0];
    const [namePart, memMiBPart] = firstLine.split(",").map((s) => s.trim());
    const memMiB = Number(memMiBPart);
    if (namePart && Number.isFinite(memMiB) && memMiB > 0) {
      return {
        vendor: "nvidia",
        name: namePart,
        vramBytes: Math.floor(memMiB * 1024 * 1024),
        unifiedMemory: false,
      };
    }
  }

  const rocm = await runCommand("rocm-smi", ["--showproductname"]);
  if (rocm && /card/i.test(rocm)) {
    return {
      vendor: "amd",
      name: "AMD ROCm GPU",
      vramBytes: null,
      unifiedMemory: false,
    };
  }

  return { vendor: "none", name: "No dedicated GPU detected", vramBytes: null, unifiedMemory: false };
}

async function detectWindowsGpu(): Promise<GpuInfo> {
  const nvidia = await runCommand("nvidia-smi", [
    "--query-gpu=name,memory.total",
    "--format=csv,noheader,nounits",
  ]);
  if (nvidia) {
    const firstLine = nvidia.split("\n")[0];
    const [namePart, memMiBPart] = firstLine.split(",").map((s) => s.trim());
    const memMiB = Number(memMiBPart);
    if (namePart && Number.isFinite(memMiB) && memMiB > 0) {
      return {
        vendor: "nvidia",
        name: namePart,
        vramBytes: Math.floor(memMiB * 1024 * 1024),
        unifiedMemory: false,
      };
    }
  }

  const ps = await runCommand("powershell.exe", [
    "-NoProfile",
    "-Command",
    "Get-CimInstance Win32_VideoController | Select-Object -First 1 Name,AdapterRAM | ConvertTo-Json",
  ]);
  if (ps) {
    try {
      const parsed = JSON.parse(ps) as { Name?: string; AdapterRAM?: number };
      const name = parsed.Name ?? "Windows GPU";
      const vendor = /nvidia/i.test(name)
        ? "nvidia"
        : /amd|radeon/i.test(name)
          ? "amd"
          : /intel/i.test(name)
            ? "intel"
            : "none";
      const vramBytes =
        typeof parsed.AdapterRAM === "number" && parsed.AdapterRAM > 0 ? parsed.AdapterRAM : null;
      return { vendor, name, vramBytes, unifiedMemory: false };
    } catch {
      // Fall through to safe default.
    }
  }

  return { vendor: "none", name: "No dedicated GPU detected", vramBytes: null, unifiedMemory: false };
}

export async function detectSystemInfo(): Promise<RawSystemInfo> {
  const platform = os.platform();
  const normalizedOs: RawSystemInfo["os"] =
    platform === "darwin" ? "macos" : platform === "win32" ? "windows" : "linux";
  const totalRamBytes = os.totalmem();
  const freeDiskBytes = detectFreeDiskBytes();

  let gpu: GpuInfo;
  if (normalizedOs === "macos") {
    gpu = await detectMacGpu(totalRamBytes);
  } else if (normalizedOs === "windows") {
    gpu = await detectWindowsGpu();
  } else {
    gpu = await detectLinuxGpu();
  }

  return {
    os: normalizedOs,
    arch: os.arch(),
    totalRamBytes,
    freeDiskBytes,
    gpu,
  };
}
