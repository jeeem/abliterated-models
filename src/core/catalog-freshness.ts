import { ModelEntry } from "./schema";

export type FreshnessStatus = "fresh" | "pilot" | "stale" | "untested" | "failed";

export interface ModelFreshnessItem {
  modelId: string;
  status: FreshnessStatus;
  testedDate: string | null;
  ageDays: number | null;
  note: string;
}

export interface CatalogFreshnessReport {
  todayIso: string;
  staleDays: number;
  items: ModelFreshnessItem[];
  freshCount: number;
  pilotCount: number;
  staleCount: number;
  untestedCount: number;
  failedCount: number;
  allVerified: boolean;
}

function parseIsoDayMs(iso: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}/.test(iso)) return null;
  const ms = Date.parse(iso.slice(0, 10) + "T00:00:00Z");
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Audits catalog models for test freshness, pilot-only status, and missing or failed test results.
 */
export function auditCatalogFreshness(
  models: ModelEntry[],
  todayIso: string,
  staleDays = 90
): CatalogFreshnessReport {
  const todayMs = parseIsoDayMs(todayIso) ?? Date.UTC(2026, 0, 1);
  const limitDays = Math.max(1, Math.floor(staleDays));
  const items: ModelFreshnessItem[] = [];

  let freshCount = 0;
  let pilotCount = 0;
  let staleCount = 0;
  let untestedCount = 0;
  let failedCount = 0;

  for (const m of models) {
    if (!m.testResult) {
      untestedCount++;
      items.push({
        modelId: m.id,
        status: "untested",
        testedDate: null,
        ageDays: null,
        note: "No recorded coding test result yet.",
      });
      continue;
    }

    if (m.testResult.status === "failed") {
      failedCount++;
      items.push({
        modelId: m.id,
        status: "failed",
        testedDate: m.testResult.date,
        ageDays: null,
        note: "Last recorded coding test failed.",
      });
      continue;
    }

    const testedMs = parseIsoDayMs(m.testResult.date);
    const ageDays = testedMs !== null ? Math.max(0, Math.floor((todayMs - testedMs) / 86_400_000)) : null;

    if (ageDays !== null && ageDays > limitDays) {
      staleCount++;
      items.push({
        modelId: m.id,
        status: "stale",
        testedDate: m.testResult.date,
        ageDays,
        note: `Last tested ${ageDays} days ago (threshold ${limitDays} days).`,
      });
    } else if (m.testResult.status === "pilot-passed") {
      pilotCount++;
      items.push({
        modelId: m.id,
        status: "pilot",
        testedDate: m.testResult.date,
        ageDays,
        note: "Pilot coding check passed.",
      });
    } else {
      freshCount++;
      items.push({
        modelId: m.id,
        status: "fresh",
        testedDate: m.testResult.date,
        ageDays,
        note: "Full coding test passed and fresh.",
      });
    }
  }

  return {
    todayIso,
    staleDays: limitDays,
    items,
    freshCount,
    pilotCount,
    staleCount,
    untestedCount,
    failedCount,
    allVerified: untestedCount === 0 && failedCount === 0 && staleCount === 0,
  };
}
