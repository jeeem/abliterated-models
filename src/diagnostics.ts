import { ReportModelAudit } from "./core/report";
import { analyzeAndPatchTemplate } from "./core/template-fix";
import { validateOllamaBaseUrl } from "./core/url-guard";
import { checkOllamaVersion, OllamaVersionCheck } from "./core/version-check";
import { OllamaClient, OllamaRunningModel, OllamaTag } from "./ollama";

export interface ModelAudit extends ReportModelAudit {
  sizeBytes: number;
  hasSmallDefaultContext: boolean;
  warnings: string[];
}

export interface SetupDiagnostics {
  ollamaRunning: boolean;
  ollamaVersion: string | null;
  ollamaVersionCheck: OllamaVersionCheck | null;
  urlWarning: string | null;
  ollamaError: string | null;
  ollamaExtensionInstalled: boolean;
  installedTags: OllamaTag[];
  runningModels: OllamaRunningModel[];
  modelAudits: ModelAudit[];
}

function parseNumCtxFromParameters(parameters?: string): number | null {
  if (!parameters) return null;
  const match = parameters.match(/num_ctx\s+(\d+)/i);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) && value > 0 ? value : null;
}

export async function runSetupDiagnostics(
  client: OllamaClient,
  ollamaExtensionInstalled: boolean
): Promise<SetupDiagnostics> {
  let ollamaRunning = false;
  let ollamaVersion: string | null = null;
  let ollamaError: string | null = null;
  let installedTags: OllamaTag[] = [];
  let runningModels: OllamaRunningModel[] = [];

  try {
    ollamaVersion = await client.getVersion();
    ollamaRunning = true;
    const [tags, running] = await Promise.all([
      client.listTags(),
      client.listRunningModels().catch(() => []),
    ]);
    installedTags = tags;
    runningModels = running;
  } catch (err) {
    ollamaError = err instanceof Error ? err.message : String(err);
  }

  const modelAudits: ModelAudit[] = [];
  if (ollamaRunning) {
    for (const tag of installedTags) {
      try {
        const show = await client.showModel(tag.name);
        const capabilities = Array.isArray(show.capabilities) ? show.capabilities : [];
        const hasTools = capabilities.includes("tools");
        const templateInfo = analyzeAndPatchTemplate(show.template ?? "");
        const paramCtx = parseNumCtxFromParameters(show.parameters);
        const hasSmallDefaultContext = paramCtx === null || paramCtx < 8192;

        const warnings: string[] = [];
        if (!hasTools) warnings.push("Missing tools capability");
        if (templateInfo.hasLateSystemBug) warnings.push("Late system message template bug");
        if (hasSmallDefaultContext) warnings.push("No custom 8K+ num_ctx set");

        modelAudits.push({
          name: tag.name,
          sizeBytes: tag.size,
          hasTools,
          hasLateSystemBug: templateInfo.hasLateSystemBug,
          contextLength: paramCtx ?? tag.details?.context_length ?? null,
          hasSmallDefaultContext,
          warnings,
        });
      } catch {
        modelAudits.push({
          name: tag.name,
          sizeBytes: tag.size,
          hasTools: false,
          hasLateSystemBug: false,
          contextLength: tag.details?.context_length ?? null,
          hasSmallDefaultContext: true,
          warnings: ["Could not inspect model metadata"],
        });
      }
    }
  }

  const ollamaVersionCheck = ollamaVersion ? checkOllamaVersion(ollamaVersion) : null;

  const urlWarning = validateOllamaBaseUrl(client.baseUrl).warning;

  return {
    ollamaRunning,
    ollamaVersion,
    ollamaVersionCheck,
    urlWarning,
    ollamaError,
    ollamaExtensionInstalled,
    installedTags,
    runningModels,
    modelAudits,
  };
}
