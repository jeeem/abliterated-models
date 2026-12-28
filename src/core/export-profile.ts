import { NormalizedMachine } from "./machine";
import { ComputerProfile, validateComputerProfile } from "./schema";

function sanitizeSlug(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9.-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned.length > 0 ? cleaned : "my-computer";
}

/**
 * Turns detected hardware into an anonymized, schema-valid ComputerProfile JSON
 * ready to submit to test-cases/computers/ in a GitHub PR.
 */
export function exportComputerProfileJson(
  machine: NormalizedMachine,
  desiredId?: string
): { profile: ComputerProfile; json: string } {
  const ramGb = Math.max(1, Math.round(machine.totalRamBytes / 1_000_000_000));
  const diskGb = Math.max(0, Math.round(machine.freeDiskBytes / 1_000_000_000));
  const defaultId = `${machine.os}-${machine.gpu.vendor}-${ramGb}gb`;
  const id = sanitizeSlug(desiredId ?? defaultId);

  const profile: ComputerProfile = {
    id,
    label: `${machine.os} (${machine.arch}) ${ramGb} GB RAM (${diskGb} GB free disk)`,
    os: machine.os,
    arch: machine.arch,
    totalRamBytes: machine.totalRamBytes,
    freeDiskBytes: machine.freeDiskBytes,
    gpu: {
      vendor: machine.gpu.vendor,
      name: machine.gpu.name,
      vramBytes: machine.gpu.vramBytes,
      unifiedMemory: machine.gpu.unifiedMemory,
    },
    notes: "Exported from Abliterated Models for VS Code (anonymized).",
  };

  const errors = validateComputerProfile(profile);
  if (errors.length > 0) {
    throw new Error(`Exported profile failed validation: ${errors.join(" ")}`);
  }

  return { profile, json: JSON.stringify(profile, null, 2) + "\n" };
}
