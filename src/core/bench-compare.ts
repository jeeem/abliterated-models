import { formatGb } from "./machine";

export interface BenchmarkComparisonEntry {
  modelName: string;
  genTokPerSec: number;
  promptTokPerSec: number;
  ttftMs: number;
  memoryBytes?: number | null;
  toolCheckPassed?: boolean | null;
}

export type BenchmarkSortBy = "genTokPerSec" | "ttftMs" | "memoryBytes";

/**
 * Formats a clean, zero-emoji, zero-em-dash Markdown table comparing multiple local model benchmark runs.
 */
export function formatBenchmarkComparison(
  entries: BenchmarkComparisonEntry[],
  sortBy: BenchmarkSortBy = "genTokPerSec"
): string {
  if (entries.length === 0) {
    return "No local benchmark entries to compare yet.";
  }

  const sorted = [...entries].sort((a, b) => {
    if (sortBy === "ttftMs") return a.ttftMs - b.ttftMs || b.genTokPerSec - a.genTokPerSec;
    if (sortBy === "memoryBytes") {
      const am = a.memoryBytes ?? Number.MAX_SAFE_INTEGER;
      const bm = b.memoryBytes ?? Number.MAX_SAFE_INTEGER;
      return am - bm || b.genTokPerSec - a.genTokPerSec;
    }
    return b.genTokPerSec - a.genTokPerSec || a.ttftMs - b.ttftMs;
  });

  const fastestName = sorted[0]!.modelName;
  const lines: string[] = [
    "| Model | Gen tok/s | Prompt tok/s | TTFT | Memory | Tool check |",
    "| --- | ---: | ---: | ---: | ---: | --- |",
  ];

  for (const e of sorted) {
    const safeName = e.modelName.replace(/\|/g, "/");
    const label = e.modelName === fastestName && sorted.length > 1 ? `**${safeName}** (top)` : safeName;
    const mem = typeof e.memoryBytes === "number" && e.memoryBytes > 0 ? formatGb(e.memoryBytes) : "N/A";
    const tool =
      e.toolCheckPassed === true ? "pass" : e.toolCheckPassed === false ? "fail" : "N/A";
    lines.push(
      `| ${label} | ${e.genTokPerSec.toFixed(1)} | ${e.promptTokPerSec.toFixed(1)} | ${Math.round(e.ttftMs)} ms | ${mem} | ${tool} |`
    );
  }

  return lines.join("\n");
}
