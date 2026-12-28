import { buildChecksumVerifyCommand } from "./checksum-verify";
import { classifyModelLicense } from "./license-check";
import { ModelEntry } from "./schema";

export interface AirgapManifest {
  schemaVersion: 1;
  modelId: string;
  name: string;
  license: string;
  licenseTier: string;
  downloadUrl: string;
  filename: string;
  fileBytes: number;
  sha256: string;
  contextAlias: string;
  recommendedContext: number;
  verifyCommands: {
    macos: string;
    linux: string;
    windows: string;
  };
  offlineModelfile: string;
  offlineCreateCommand: string;
}

/**
 * Generates a deterministic JSON manifest for transferring and importing a catalog GGUF on air-gapped machines.
 */
export function buildAirgapManifest(model: ModelEntry): AirgapManifest {
  const lic = classifyModelLicense(model.license);
  const downloadUrl = `https://huggingface.co/${model.hfRepo}/resolve/main/${model.hfFile}`;
  const offlineModelfile = [
    `FROM ./${model.hfFile}`,
    `PARAMETER num_ctx ${model.recommendedContext}`,
  ].join("\n");

  return {
    schemaVersion: 1,
    modelId: model.id,
    name: model.name,
    license: model.license,
    licenseTier: lic.tier,
    downloadUrl,
    filename: model.hfFile,
    fileBytes: model.fileBytes,
    sha256: model.sha256,
    contextAlias: model.contextAlias,
    recommendedContext: model.recommendedContext,
    verifyCommands: {
      macos: buildChecksumVerifyCommand(model, "macos"),
      linux: buildChecksumVerifyCommand(model, "linux"),
      windows: buildChecksumVerifyCommand(model, "windows"),
    },
    offlineModelfile,
    offlineCreateCommand: `ollama create ${model.contextAlias} -f Modelfile`,
  };
}
