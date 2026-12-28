import * as fs from "node:fs";
import * as path from "node:path";

export type Rating = "works-for-coding" | "chat-only" | "too-big";

export interface ModelTestResult {
  status: "pilot-passed" | "passed" | "failed";
  tasksPassed: number;
  tasksRun: number;
  validToolCalls: number;
  totalToolCalls: number;
  date: string;
  notes: string;
}

export interface ModelEntry {
  id: string;
  name: string;
  family: string;
  parametersB: number;
  quantization: string;
  abliterated: boolean;
  hfRepo: string;
  hfFile: string;
  ollamaTag: string;
  contextAlias: string;
  fileBytes: number;
  sha256: string;
  license: string;
  supportsTools: boolean;
  recommendedContext: number;
  memoryAtTestedContextBytes: number | null;
  testedContext: number | null;
  testResult: ModelTestResult | null;
  notes: string;
}

export type GpuVendor = "apple" | "nvidia" | "amd" | "intel" | "none";

export interface GpuInfo {
  vendor: GpuVendor;
  name: string;
  vramBytes: number | null;
  unifiedMemory: boolean;
}

export interface RawSystemInfo {
  os: "macos" | "windows" | "linux";
  arch: string;
  totalRamBytes: number;
  freeDiskBytes: number;
  gpu: GpuInfo;
  explicitUsableMemoryBytes?: number;
}

export interface ComputerProfile extends RawSystemInfo {
  id: string;
  label: string;
  notes?: string;
}

export interface PickTestCase {
  computerId: string;
  targetContext: number;
  expectedBestModelId: string | null;
  expectedRatings: Record<string, Rating>;
  notes?: string;
}

const SHA256_RE = /^[a-f0-9]{64}$/;
const SLUG_RE = /^[a-z0-9][a-z0-9.-]*$/;
const VALID_OS = new Set(["macos", "windows", "linux"]);
const VALID_VENDORS = new Set(["apple", "nvidia", "amd", "intel", "none"]);
const VALID_RATINGS = new Set<Rating>(["works-for-coding", "chat-only", "too-big"]);
const VALID_TEST_STATUS = new Set(["pilot-passed", "passed", "failed"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isPositiveNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

export function validateModelEntry(raw: unknown): string[] {
  const errors: string[] = [];
  if (!isRecord(raw)) {
    return ["Model entry must be a JSON object."];
  }

  if (!isNonEmptyString(raw.id) || !SLUG_RE.test(raw.id)) {
    errors.push("id must be a lowercase slug.");
  }
  if (!isNonEmptyString(raw.name)) errors.push("name must be a non-empty string.");
  if (!isNonEmptyString(raw.family)) errors.push("family must be a non-empty string.");
  if (!isPositiveNumber(raw.parametersB)) errors.push("parametersB must be a positive number.");
  if (!isNonEmptyString(raw.quantization)) errors.push("quantization must be a non-empty string.");
  if (typeof raw.abliterated !== "boolean") errors.push("abliterated must be a boolean.");
  if (!isNonEmptyString(raw.hfRepo) || !raw.hfRepo.includes("/")) {
    errors.push("hfRepo must be owner/repo.");
  }
  if (!isNonEmptyString(raw.hfFile) || !raw.hfFile.endsWith(".gguf")) {
    errors.push("hfFile must end with .gguf.");
  }
  if (!isNonEmptyString(raw.ollamaTag)) errors.push("ollamaTag must be a non-empty string.");
  if (!isNonEmptyString(raw.contextAlias)) errors.push("contextAlias must be a non-empty string.");
  if (!isPositiveNumber(raw.fileBytes) || !Number.isInteger(raw.fileBytes)) {
    errors.push("fileBytes must be a positive integer.");
  }
  if (!isNonEmptyString(raw.sha256) || !SHA256_RE.test(raw.sha256)) {
    errors.push("sha256 must be a 64-character lowercase hex string.");
  }
  if (!isNonEmptyString(raw.license)) errors.push("license must be a non-empty string.");
  if (typeof raw.supportsTools !== "boolean") errors.push("supportsTools must be a boolean.");
  if (!isPositiveNumber(raw.recommendedContext) || !Number.isInteger(raw.recommendedContext)) {
    errors.push("recommendedContext must be a positive integer.");
  }

  if (raw.memoryAtTestedContextBytes !== null) {
    if (
      !isPositiveNumber(raw.memoryAtTestedContextBytes) ||
      !Number.isInteger(raw.memoryAtTestedContextBytes)
    ) {
      errors.push("memoryAtTestedContextBytes must be a positive integer or null.");
    }
    if (!isPositiveNumber(raw.testedContext) || !Number.isInteger(raw.testedContext)) {
      errors.push("testedContext must be set when memoryAtTestedContextBytes is present.");
    }
  } else if (raw.testedContext !== null) {
    errors.push("testedContext must be null when memoryAtTestedContextBytes is null.");
  }

  if (raw.testResult !== null) {
    if (!isRecord(raw.testResult)) {
      errors.push("testResult must be an object or null.");
    } else {
      if (!isNonEmptyString(raw.testResult.status) || !VALID_TEST_STATUS.has(raw.testResult.status)) {
        errors.push("testResult.status must be pilot-passed, passed, or failed.");
      }
      if (
        typeof raw.testResult.tasksPassed !== "number" ||
        typeof raw.testResult.tasksRun !== "number" ||
        raw.testResult.tasksRun < 1 ||
        raw.testResult.tasksPassed < 0 ||
        raw.testResult.tasksPassed > raw.testResult.tasksRun
      ) {
        errors.push("testResult tasksPassed/tasksRun counts are invalid.");
      }
      if (
        typeof raw.testResult.validToolCalls !== "number" ||
        typeof raw.testResult.totalToolCalls !== "number" ||
        raw.testResult.totalToolCalls < 0 ||
        raw.testResult.validToolCalls < 0 ||
        raw.testResult.validToolCalls > raw.testResult.totalToolCalls
      ) {
        errors.push("testResult tool call counts are invalid.");
      }
      if (!isNonEmptyString(raw.testResult.date)) {
        errors.push("testResult.date must be a non-empty string.");
      }
      if (typeof raw.testResult.notes !== "string") {
        errors.push("testResult.notes must be a string.");
      }
    }
  }

  if (typeof raw.notes !== "string") errors.push("notes must be a string.");

  return errors;
}

export function validateComputerProfile(raw: unknown): string[] {
  const errors: string[] = [];
  if (!isRecord(raw)) {
    return ["Computer profile must be a JSON object."];
  }

  if (!isNonEmptyString(raw.id) || !SLUG_RE.test(raw.id)) {
    errors.push("id must be a lowercase slug.");
  }
  if (!isNonEmptyString(raw.label)) errors.push("label must be a non-empty string.");
  if (!isNonEmptyString(raw.os) || !VALID_OS.has(raw.os)) {
    errors.push("os must be macos, windows, or linux.");
  }
  if (!isNonEmptyString(raw.arch)) errors.push("arch must be a non-empty string.");
  if (!isPositiveNumber(raw.totalRamBytes)) errors.push("totalRamBytes must be a positive number.");
  if (typeof raw.freeDiskBytes !== "number" || !Number.isFinite(raw.freeDiskBytes) || raw.freeDiskBytes < 0) {
    errors.push("freeDiskBytes must be a non-negative number.");
  }
  if (raw.explicitUsableMemoryBytes !== undefined) {
    if (!isPositiveNumber(raw.explicitUsableMemoryBytes)) {
      errors.push("explicitUsableMemoryBytes must be a positive number when set.");
    }
  }

  if (!isRecord(raw.gpu)) {
    errors.push("gpu must be an object.");
  } else {
    if (!isNonEmptyString(raw.gpu.vendor) || !VALID_VENDORS.has(raw.gpu.vendor)) {
      errors.push("gpu.vendor must be apple, nvidia, amd, intel, or none.");
    }
    if (!isNonEmptyString(raw.gpu.name)) errors.push("gpu.name must be a non-empty string.");
    if (raw.gpu.vramBytes !== null && (!isPositiveNumber(raw.gpu.vramBytes))) {
      errors.push("gpu.vramBytes must be a positive number or null.");
    }
    if (typeof raw.gpu.unifiedMemory !== "boolean") {
      errors.push("gpu.unifiedMemory must be a boolean.");
    }
  }

  return errors;
}

export function validatePickTestCase(raw: unknown): string[] {
  const errors: string[] = [];
  if (!isRecord(raw)) {
    return ["Pick test case must be a JSON object."];
  }
  if (!isNonEmptyString(raw.computerId)) errors.push("computerId must be a non-empty string.");
  if (!isPositiveNumber(raw.targetContext) || !Number.isInteger(raw.targetContext)) {
    errors.push("targetContext must be a positive integer.");
  }
  if (raw.expectedBestModelId !== null && !isNonEmptyString(raw.expectedBestModelId)) {
    errors.push("expectedBestModelId must be a non-empty string or null.");
  }
  if (!isRecord(raw.expectedRatings)) {
    errors.push("expectedRatings must be an object.");
  } else {
    for (const [modelId, rating] of Object.entries(raw.expectedRatings)) {
      if (!VALID_RATINGS.has(rating as Rating)) {
        errors.push(`expectedRatings.${modelId} has invalid rating "${String(rating)}".`);
      }
    }
  }
  return errors;
}

function loadJsonDir<T>(dirPath: string): { file: string; data: T }[] {
  const entries = fs
    .readdirSync(dirPath)
    .filter((name) => name.endsWith(".json"))
    .sort();
  return entries.map((file) => {
    const raw = fs.readFileSync(path.join(dirPath, file), "utf8");
    return { file, data: JSON.parse(raw) as T };
  });
}

export function loadCatalogFromDir(dirPath: string): ModelEntry[] {
  return loadJsonDir<ModelEntry>(dirPath).map((entry) => {
    const errors = validateModelEntry(entry.data);
    if (errors.length > 0) {
      throw new Error(`Invalid model file ${entry.file}: ${errors.join(" ")}`);
    }
    return entry.data;
  });
}

export function loadComputersFromDir(dirPath: string): ComputerProfile[] {
  return loadJsonDir<ComputerProfile>(dirPath).map((entry) => {
    const errors = validateComputerProfile(entry.data);
    if (errors.length > 0) {
      throw new Error(`Invalid computer file ${entry.file}: ${errors.join(" ")}`);
    }
    return entry.data;
  });
}

export function loadPickCasesFromDir(dirPath: string): PickTestCase[] {
  return loadJsonDir<PickTestCase>(dirPath).map((entry) => {
    const errors = validatePickTestCase(entry.data);
    if (errors.length > 0) {
      throw new Error(`Invalid pick case ${entry.file}: ${errors.join(" ")}`);
    }
    return entry.data;
  });
}
