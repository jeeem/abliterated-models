export interface OllamaTimingSample {
  promptEvalCount?: number;
  promptEvalDurationNs?: number;
  evalCount?: number;
  evalDurationNs?: number;
  loadDurationNs?: number;
  totalDurationNs?: number;
}

export type ResponsivenessGrade = "instant" | "smooth" | "usable" | "sluggish";

export interface BenchmarkSummary {
  sampleCount: number;
  promptTokPerSec: number;
  genTokPerSec: number;
  ttftMs: number;
  p50GenMs: number;
  p95GenMs: number;
  coldLoadDetected: boolean;
  grade: ResponsivenessGrade;
  summaryLine: string;
}

function safeRate(count: number | undefined, durationNs: number | undefined): number {
  if (!count || !durationNs || !Number.isFinite(count) || !Number.isFinite(durationNs)) return 0;
  if (count <= 0 || durationNs <= 0) return 0;
  return count / (durationNs / 1e9);
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx]!;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * Summarizes one or more Ollama /api/chat timing payloads into throughput and latency metrics.
 */
export function summarizeBenchmarkRun(samples: OllamaTimingSample[]): BenchmarkSummary {
  if (samples.length === 0) {
    return {
      sampleCount: 0,
      promptTokPerSec: 0,
      genTokPerSec: 0,
      ttftMs: 0,
      p50GenMs: 0,
      p95GenMs: 0,
      coldLoadDetected: false,
      grade: "sluggish",
      summaryLine: "No benchmark samples recorded.",
    };
  }

  const promptRates: number[] = [];
  const genRates: number[] = [];
  const ttfts: number[] = [];
  const genMsList: number[] = [];
  let coldLoadDetected = false;

  for (const s of samples) {
    const pr = safeRate(s.promptEvalCount, s.promptEvalDurationNs);
    const gr = safeRate(s.evalCount, s.evalDurationNs);
    if (pr > 0) promptRates.push(pr);
    if (gr > 0) genRates.push(gr);

    const loadMs = s.loadDurationNs && s.loadDurationNs > 0 ? s.loadDurationNs / 1e6 : 0;
    const prefillMs = s.promptEvalDurationNs && s.promptEvalDurationNs > 0 ? s.promptEvalDurationNs / 1e6 : 0;
    const genMs = s.evalDurationNs && s.evalDurationNs > 0 ? s.evalDurationNs / 1e6 : 0;

    if (loadMs > 1000) coldLoadDetected = true;
    ttfts.push(loadMs + prefillMs);
    if (genMs > 0) genMsList.push(genMs);
  }

  const avg = (arr: number[]) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
  const promptTokPerSec = round1(avg(promptRates));
  const genTokPerSec = round1(avg(genRates));
  const ttftMs = Math.round(avg(ttfts));
  const sortedGen = [...genMsList].sort((a, b) => a - b);
  const p50GenMs = Math.round(percentile(sortedGen, 50));
  const p95GenMs = Math.round(percentile(sortedGen, 95));

  const grade: ResponsivenessGrade =
    genTokPerSec >= 35
      ? "instant"
      : genTokPerSec >= 18
        ? "smooth"
        : genTokPerSec >= 8
          ? "usable"
          : "sluggish";

  const summaryLine = `${genTokPerSec} tok/s gen | ${promptTokPerSec} tok/s prompt | TTFT ${ttftMs}ms | ${grade}`;

  return {
    sampleCount: samples.length,
    promptTokPerSec,
    genTokPerSec,
    ttftMs,
    p50GenMs,
    p95GenMs,
    coldLoadDetected,
    grade,
    summaryLine,
  };
}
