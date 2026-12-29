import * as crypto from "node:crypto";
import * as vscode from "vscode";
import { CheckResult, runPostInstallCheck } from "./check";
import { reconcileActiveModel } from "./core/active-heal";
import { buildAirgapManifest } from "./core/airgap-manifest";
import { resolveSafeAlias } from "./core/alias";
import { buildCleanupPlan } from "./core/cleanup-plan";
import { compareTwoModels } from "./core/compare";
import { computeContextHeadroom } from "./core/context-headroom";
import { getOllamaStartGuide } from "./core/daemon-cmd";
import { detectInstalledDrift } from "./core/digest-drift";
import { estimateDownloadDuration } from "./core/eta-estimate";
import { exportComputerProfileJson } from "./core/export-profile";
import { ContextChoice, DEFAULT_TARGET_CONTEXT, SupportedContextTokens } from "./core/fit";
import { nextPollDelayMs } from "./core/health-poll";
import {
  applyHardwareOverride,
  formatGb,
  HardwareOverride,
  NormalizedMachine,
  normalizeMachine,
} from "./core/machine";
import { checkLoadedMemoryConflict } from "./core/memory-conflict";
import { buildModelfile } from "./core/modelfile";
import { computeOffloadSplit } from "./core/offload";
import { buildOllamaEnvConfig } from "./core/ollama-env";
import { findOrphanManagedModels, OrphanReport } from "./core/orphans";
import { pickModels, SortMode } from "./core/pick";
import { runPreflightCheck } from "./core/preflight";
import { PullLock } from "./core/pull-lock";
import { getRecoveryHint, RecoveryHint } from "./core/recovery";
import { detectRemoteEnvironmentHint } from "./core/remote-env";
import { formatSetupReport } from "./core/report";
import { recommendRuntimeParams } from "./core/runtime-params";
import { ModelEntry } from "./core/schema";
import { buildOfflineSetupScript } from "./core/setup-bundle";
import { predictSpeedTier } from "./core/speed-tier";
import { computeManagedStorage } from "./core/storage";
import { getSystemPromptPreset, SYSTEM_PROMPT_PRESETS, SystemPromptPresetId } from "./core/system-prompts";
import {
  buildNormalizedTagSet,
  formatShortMachineLabel,
  hasOllamaTag,
  HeroStatus,
  normalizeOllamaTag,
  resolveHeroSelection,
} from "./core/tag-match";
import { buildThinkingLevelsSnippet } from "./core/thinking-snippet";
import { estimateFileTokenBudget } from "./core/token-budget";
import { gradeToolCallResult } from "./core/tool-audit";
import { adviseHardwareUpgrade } from "./core/upgrade-advisor";
import { recommendContextForWorkspace } from "./core/workspace-context";
import { detectSystemInfo } from "./detect";
import { runSetupDiagnostics, SetupDiagnostics } from "./diagnostics";
import { OllamaClient, OllamaError, PullProgress } from "./ollama";
import { confirmInstallPrompt, ensureOllamaReady } from "./ollama-runtime";

export interface PanelCallbacks {
  extensionVersion: string;
  getInstalledByUs: () => Set<string>;
  recordInstalledByUs: (modelName: string) => Promise<void>;
  removeInstalledByUs: (modelName: string) => Promise<void>;
  getActiveModel: () => string | undefined;
  setActiveModel: (modelName: string) => Promise<void>;
  getPreferFastMode: () => boolean;
  getShowAdvancedTools: () => boolean;
  getRuntimeDir: () => string;
}

interface ModelViewState {
  id: string;
  name: string;
  ollamaTag: string;
  contextAlias: string;
  hfUrl: string;
  license: string;
  abliterated: boolean;
  downloadSizeLabel: string;
  downloadEtaLabel: string;
  speedTierLabel: string;
  fileBytes: number;
  targetContext: number;
  rating: string;
  ratingLabel: string;
  reason: string;
  installed: boolean;
  contextReady: boolean;
  canRemove: boolean;
  isActive: boolean;
  tested: boolean;
  checkResult: CheckResult | null;
}

export class AbliteratedModelsViewProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = "abliteratedModels.panel";

  private view: vscode.WebviewView | undefined;
  private activePulls = new Map<string, AbortController>();
  private pullLock = new PullLock();
  private checkResults = new Map<string, CheckResult>();
  private lastAnyCheck: CheckResult | null = null;
  private lastMachine: NormalizedMachine | null = null;
  private lastDiagnostics: SetupDiagnostics | null = null;
  private lastOrphans: OrphanReport | null = null;
  private contextChoice: ContextChoice = "auto";
  private sortMode: SortMode = "best-fit";
  private fastModeOverride: boolean | null = null;
  private hardwareOverride: HardwareOverride = {};
  private consecutiveOllamaFailures = 0;
  private pollTimer: ReturnType<typeof setTimeout> | null = null;
  private lastShowAdvancedTools = false;
  private triedAutoStart = false;

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly loadCatalog: () => ModelEntry[],
    private readonly getClient: () => OllamaClient,
    private readonly getDefaultContext: () => number,
    private readonly callbacks: PanelCallbacks
  ) {}

  resolveWebviewView(webviewView: vscode.WebviewView): void {
    this.view = webviewView;
    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [this.extensionUri],
    };

    webviewView.onDidDispose(() => {
      if (this.pollTimer) {
        clearTimeout(this.pollTimer);
        this.pollTimer = null;
      }
    });

    this.lastShowAdvancedTools = this.callbacks.getShowAdvancedTools();

    webviewView.onDidChangeVisibility(() => {
      if (webviewView.visible) {
        void this.refresh();
      }
    });

    webviewView.webview.onDidReceiveMessage(
      async (msg: {
        type: string;
        modelId?: string;
        leftId?: string;
        rightId?: string;
        modelName?: string;
        contextChoice?: string;
        sortMode?: SortMode;
        fastMode?: boolean;
        usableMemoryGb?: number | null;
        freeDiskGb?: number | null;
        cliCommand?: string;
      }) => {
        switch (msg.type) {
          case "refresh":
            await this.refresh();
            break;
          case "oneClickSetup":
            if (msg.modelId) await this.handleOneClickSetup(msg.modelId);
            break;
          case "cancelInstall":
            if (msg.modelId) this.handleCancelInstall(msg.modelId);
            break;
          case "setupContext":
            if (msg.modelId) await this.handleSetupContext(msg.modelId);
            break;
          case "useModel":
            if (msg.modelName) {
              await this.callbacks.setActiveModel(msg.modelName);
              await this.refresh();
              await vscode.commands.executeCommand("abliteratedModels.openChat");
            }
            break;
          case "check":
            if (msg.modelId) await this.handleCheckCatalogModel(msg.modelId);
            break;
          case "checkAnyModel":
            if (msg.modelName) await this.handleCheckAnyModel(msg.modelName);
            break;
          case "unloadModel":
            if (msg.modelName) await this.handleUnloadModel(msg.modelName);
            break;
          case "warmUpModel":
            if (msg.modelName) await this.handleWarmUpModel(msg.modelName);
            break;
          case "remove":
            if (msg.modelId) await this.handleRemove(msg.modelId);
            break;
          case "cleanOrphans":
            await this.handleCleanOrphans();
            break;
          case "compareModels":
            if (msg.leftId && msg.rightId) await this.handleCompareModels(msg.leftId, msg.rightId);
            break;
          case "exportProfile":
            await this.exportComputerProfileToClipboard();
            break;
          case "copyThinkingSnippet": {
            const active = this.callbacks.getActiveModel() || this.lastDiagnostics?.installedTags[0]?.name;
            if (!active) {
              void vscode.window.showInformationMessage("Install or select a model first.");
            } else {
              const snippet = buildThinkingLevelsSnippet(active, false);
              await vscode.env.clipboard.writeText(snippet);
              void vscode.window.showInformationMessage(`Copied ollama.thinkingLevels JSON for ${active}.`);
            }
            break;
          }
          case "setContextChoice":
            if (msg.contextChoice === "auto") {
              this.contextChoice = "auto";
            } else {
              const n = Number(msg.contextChoice);
              if (n === 8192 || n === 16384 || n === 32768) {
                this.contextChoice = n;
              }
            }
            await this.refresh();
            break;
          case "setSortMode":
            if (msg.sortMode) {
              this.sortMode = msg.sortMode;
              await this.refresh();
            }
            break;
          case "setFastMode":
            this.fastModeOverride = Boolean(msg.fastMode);
            await this.refresh();
            break;
          case "setHardwareOverride":
            this.hardwareOverride = {
              usableMemoryGb: msg.usableMemoryGb ?? null,
              freeDiskGb: msg.freeDiskGb ?? null,
            };
            await this.refresh();
            break;
          case "resetHardwareOverride":
            this.hardwareOverride = {};
            await this.refresh();
            break;
          case "copySetupReport":
            await this.copySetupReportToClipboard();
            break;
          case "copyModelfile":
            await this.copyModelfileToClipboard(msg.cliCommand as SystemPromptPresetId | undefined);
            break;
          case "copySetupScript":
            await this.copySetupScriptToClipboard();
            break;
          case "copyOllamaEnv":
            await this.copyOllamaEnvToClipboard();
            break;
          case "copyAirgapManifest":
            await this.copyAirgapManifestToClipboard();
            break;
          case "copySystemPrompt": {
            const preset = getSystemPromptPreset(msg.cliCommand ?? "concise-coder");
            if (preset) {
              await vscode.env.clipboard.writeText(preset.prompt);
              void vscode.window.showInformationMessage(
                `Copied "${preset.label}" coding prompt (~${preset.estimatedTokens} tokens).`
              );
            }
            break;
          }
          case "copyCli":
            if (msg.cliCommand) {
              await vscode.env.clipboard.writeText(msg.cliCommand);
              void vscode.window.showInformationMessage(`Copied: ${msg.cliCommand}`);
            }
            break;
          case "installOllamaExtension":
            await vscode.commands.executeCommand(
              "workbench.extensions.installExtension",
              "Ollama.ollama"
            );
            break;
          case "openChat":
            await vscode.commands.executeCommand("abliteratedModels.openChat");
            break;
          case "openSettings":
            await vscode.commands.executeCommand(
              "workbench.action.openSettings",
              "@ext:jeeem.abliterated-models"
            );
            break;
          case "openOllamaSite":
            await vscode.env.openExternal(vscode.Uri.parse("https://ollama.com"));
            break;
          case "openExternal":
            if (msg.cliCommand) {
              await vscode.env.openExternal(vscode.Uri.parse(msg.cliCommand));
            }
            break;
        }
      }
    );

    webviewView.webview.html = this.buildHtml(webviewView.webview, this.lastShowAdvancedTools);
    void this.refresh();
  }

  private getEffectiveFastMode(): boolean {
    return this.fastModeOverride ?? this.callbacks.getPreferFastMode();
  }

  private scheduleOfflinePoll(): void {
    if (this.pollTimer) clearTimeout(this.pollTimer);
    const delay = nextPollDelayMs(this.consecutiveOllamaFailures);
    this.pollTimer = setTimeout(() => {
      this.pollTimer = null;
      if (this.view?.visible) {
        void this.refresh();
      }
    }, delay);
  }

  async refresh(): Promise<void> {
    if (!this.view) return;

    const showAdvancedTools = this.callbacks.getShowAdvancedTools();
    if (showAdvancedTools !== this.lastShowAdvancedTools) {
      this.lastShowAdvancedTools = showAdvancedTools;
      this.view.webview.html = this.buildHtml(this.view.webview, showAdvancedTools);
    }

    const raw = await detectSystemInfo();
    const detected = normalizeMachine(raw);
    const machine = applyHardwareOverride(detected, this.hardwareOverride);
    this.lastMachine = machine;

    const ollamaExtInstalled = Boolean(vscode.extensions.getExtension("Ollama.ollama"));
    let diag = await runSetupDiagnostics(this.getClient(), ollamaExtInstalled);

    if (!diag.ollamaRunning && !this.triedAutoStart) {
      this.triedAutoStart = true;
      const started = await ensureOllamaReady({
        baseUrl: this.getClient().baseUrl,
        runtimeDir: this.callbacks.getRuntimeDir(),
        allowInstall: false,
        waitMs: 8000,
      });
      if (started.ok) {
        diag = await runSetupDiagnostics(this.getClient(), ollamaExtInstalled);
      }
    }

    this.lastDiagnostics = diag;

    if (!diag.ollamaRunning) {
      this.consecutiveOllamaFailures++;
      this.scheduleOfflinePoll();
    } else {
      this.consecutiveOllamaFailures = 0;
      this.triedAutoStart = false;
      if (this.pollTimer) {
        clearTimeout(this.pollTimer);
        this.pollTimer = null;
      }
    }

    const rawTagList: string[] = [];
    const installedTags = new Set<string>();
    for (const tag of diag.installedTags) {
      if (tag.name) {
        rawTagList.push(tag.name);
        installedTags.add(tag.name);
      }
      if (tag.model) {
        rawTagList.push(tag.model);
        installedTags.add(tag.model);
      }
    }
    const normalizedTags = buildNormalizedTagSet(rawTagList);

    const catalog = this.loadCatalog();
    const installedByUs = this.callbacks.getInstalledByUs();
    const orphans = findOrphanManagedModels(installedByUs, installedTags, catalog);
    this.lastOrphans = orphans;

    const choice: ContextChoice =
      this.contextChoice === "auto"
        ? "auto"
        : (this.contextChoice ?? (this.getDefaultContext() as ContextChoice) ?? DEFAULT_TARGET_CONTEXT);

    const { recommended, ranked } = pickModels(machine, catalog, choice, this.sortMode);
    let activeModel = this.callbacks.getActiveModel();
    if (diag.ollamaRunning && activeModel) {
      const healed = reconcileActiveModel(activeModel, installedTags, catalog);
      if (healed.changed) {
        activeModel = healed.nextActiveModel ?? undefined;
        await this.callbacks.setActiveModel(healed.nextActiveModel ?? "");
      }
    }

    const heroSelection = resolveHeroSelection({
      recommendedId: recommended?.model.id ?? null,
      catalog,
      installedTags: rawTagList,
      activeModel,
    });
    if (diag.ollamaRunning && heroSelection.autoDetectedActiveModel) {
      activeModel = heroSelection.autoDetectedActiveModel;
      await this.callbacks.setActiveModel(activeModel);
    }

    const activeClean = activeModel ? normalizeOllamaTag(activeModel) : "";
    const shortMachineLabel = formatShortMachineLabel(machine);

    const models: ModelViewState[] = ranked.map((ev) => {
      const m = ev.model;
      const baseInstalled = hasOllamaTag(normalizedTags, m.ollamaTag);
      const contextReady = hasOllamaTag(normalizedTags, m.contextAlias);
      const installed = baseInstalled || contextReady;
      const ratingLabel =
        ev.rating === "works-for-coding"
          ? "Works for coding"
          : ev.rating === "chat-only"
            ? "Chat only"
            : "Too big";

      return {
        id: m.id,
        name: m.name,
        ollamaTag: m.ollamaTag,
        contextAlias: m.contextAlias,
        hfUrl: `https://huggingface.co/${m.hfRepo}`,
        license: m.license,
        abliterated: m.abliterated,
        downloadSizeLabel: formatGb(m.fileBytes),
        downloadEtaLabel: estimateDownloadDuration(m.fileBytes, 100).label,
        speedTierLabel: predictSpeedTier(machine, ev.requiredCodingMemoryBytes).label,
        fileBytes: m.fileBytes,
        targetContext: ev.targetContext,
        rating: ev.rating,
        ratingLabel,
        reason: ev.reason,
        installed,
        contextReady,
        canRemove:
          (baseInstalled && installedByUs.has(m.ollamaTag)) ||
          (contextReady && installedByUs.has(m.contextAlias)),
        isActive:
          activeClean !== "" &&
          (activeClean === normalizeOllamaTag(m.contextAlias) ||
            activeClean === normalizeOllamaTag(m.ollamaTag)),
        tested: m.testResult !== null,
        checkResult: this.checkResults.get(m.id) ?? null,
      };
    });

    const heroModel = heroSelection.heroModelId
      ? models.find((m) => m.id === heroSelection.heroModelId) ?? null
      : null;

    const managedStorage = computeManagedStorage(installedByUs, diag.installedTags);
    const remoteHint = detectRemoteEnvironmentHint(vscode.env.remoteName, this.getClient().baseUrl);
    const activeDocChars = vscode.window.activeTextEditor?.document.getText().length ?? 0;
    const fileBudget =
      activeDocChars > 0
        ? estimateFileTokenBudget(activeDocChars, recommended?.targetContext ?? DEFAULT_TARGET_CONTEXT)
        : null;
    const memoryConflict =
      recommended && diag.runningModels.length > 0
        ? checkLoadedMemoryConflict(
            machine,
            diag.runningModels,
            recommended.model.contextAlias,
            recommended.requiredCodingMemoryBytes
          )
        : null;

    let workspaceHint = "Bundled catalog works offline.";
    if (showAdvancedTools) {
      try {
        const uris = await vscode.workspace.findFiles("**/*", "**/node_modules/**", 200);
        const maxCtx = (recommended?.targetContext ?? 32768) as SupportedContextTokens;
        const wsRec = recommendContextForWorkspace({ fileCount: uris.length, largestFileBytes: 0 }, maxCtx);
        workspaceHint = wsRec.reason;
      } catch {
        // Safe fallback when no folder is open.
      }
    }

    const daemonGuide = getOllamaStartGuide(machine.os);
    const driftReport = detectInstalledDrift(
      diag.installedTags.map((t) => ({
        name: t.name,
        size: t.size,
        digest: t.digest,
        quantization: t.details?.quantization_level,
        parameterSize: t.details?.parameter_size,
      })),
      catalog
    );
    const runtimeParamsHint = recommended
      ? recommendRuntimeParams(machine, recommended.model, "coding").rationale
      : null;
    const headroom = computeContextHeadroom(
      recommended?.targetContext ?? DEFAULT_TARGET_CONTEXT,
      getSystemPromptPreset("concise-coder")?.estimatedTokens ?? 40,
      fileBudget?.estimatedTokens ?? 0,
      0
    );
    const cleanupPlan =
      recommended && machine.freeDiskBytes < recommended.model.fileBytes * 1.25
        ? buildCleanupPlan(
            diag.installedTags.map((t) => ({ name: t.name, size: t.size })),
            activeModel,
            catalog,
            Math.ceil(recommended.model.fileBytes * 1.25 - machine.freeDiskBytes)
          )
        : null;
    const upgradeAdvice = adviseHardwareUpgrade(machine, catalog);
    const lastCheckGrade = this.lastAnyCheck ? gradeToolCallResult(this.lastAnyCheck) : null;

    await this.view.webview.postMessage({
      type: "state",
      payload: {
        showAdvancedTools,
        shortMachineLabel,
        machineSummary: machine.memorySummary,
        workspaceHint,
        isSimulated: Boolean(machine.isSimulated),
        contextChoice: String(this.contextChoice),
        sortMode: this.sortMode,
        fastMode: this.getEffectiveFastMode(),
        heroStatus: heroSelection.status as HeroStatus,
        recommended: heroModel,
        models,
        diagnostics: {
          ollamaRunning: diag.ollamaRunning,
          ollamaVersion: diag.ollamaVersion,
          ollamaVersionWarning:
            diag.ollamaVersionCheck && !diag.ollamaVersionCheck.meetsRecommended
              ? diag.ollamaVersionCheck.message
              : null,
          ollamaError: diag.ollamaError,
          urlWarning: diag.urlWarning,
          managedStorageSummary: managedStorage.summary,
          remoteHint: remoteHint.hint,
          fileBudgetMessage: fileBudget ? fileBudget.message : null,
          memoryConflictMessage: memoryConflict?.hasConflict ? memoryConflict.message : null,
          ollamaExtensionInstalled: diag.ollamaExtensionInstalled,
          installedNames: diag.installedTags.map((t) => t.name),
          runningModels: diag.runningModels.map((r) => ({
            name: r.name,
            sizeLabel: formatGb(r.size),
            vramLabel: formatGb(r.size_vram),
            offloadLabel: computeOffloadSplit(r.size, r.size_vram).label,
            contextLength: r.context_length ?? null,
          })),
          modelAudits: diag.modelAudits,
          orphans,
          daemonStartSummary: !diag.ollamaRunning
            ? `${daemonGuide.primaryCommand} (logs: ${daemonGuide.defaultLogPath})`
            : null,
          driftSummary:
            driftReport.driftedCount > 0
              ? `Model drift: ${driftReport.driftedCount} installed tag(s) differ from catalog specs.`
              : null,
          runtimeParamsHint,
          headroomSummary:
            headroom.tip ??
            `Context headroom: ${headroom.remainingPromptTokens.toLocaleString()} prompt tokens free (${headroom.status}).`,
          cleanupSummary: cleanupPlan ? cleanupPlan.summary : null,
          upgradeAdviceSummary: upgradeAdvice.summary,
          lastCheckAdvice: lastCheckGrade?.advice ?? null,
          systemPrompts: SYSTEM_PROMPT_PRESETS.map((p) => ({
            id: p.id,
            label: `${p.label} (~${p.estimatedTokens} tok)`,
          })),
        },
        lastAnyCheck: this.lastAnyCheck,
      },
    });
  }

  private findModel(modelId: string): ModelEntry | undefined {
    return this.loadCatalog().find((m) => m.id === modelId);
  }

  async handleOneClickSetup(modelId: string): Promise<void> {
    const catalog = this.loadCatalog();
    const model = catalog.find((m) => m.id === modelId);
    if (!model) return;

    const raw = await detectSystemInfo();
    const machine = applyHardwareOverride(normalizeMachine(raw), this.hardwareOverride);
    const { ranked } = pickModels(machine, [model], this.contextChoice);
    const targetContext = ranked[0]?.targetContext ?? this.getDefaultContext() ?? DEFAULT_TARGET_CONTEXT;

    const preflight = runPreflightCheck(machine, model, catalog, targetContext);
    if (!preflight.allowed) {
      void vscode.window.showWarningMessage(`${preflight.title}: ${preflight.reason}`);
      return;
    }

    const lock = this.pullLock.acquire(modelId);
    if (!lock.acquired) {
      void vscode.window.showWarningMessage(
        `Another model download (${lock.busyWith}) is already running. Cancel it or wait for it to finish.`
      );
      return;
    }

    const controller = new AbortController();
    this.activePulls.set(modelId, controller);

    const postProgress = (
      progress:
        | PullProgress
        | { status: string; percent?: number; label?: string; done?: boolean; recovery?: RecoveryHint }
    ) => {
      void this.view?.webview.postMessage({
        type: "pullProgress",
        modelId,
        progress,
      });
    };

    try {
      postProgress({ status: "Preparing local runtime...", label: "Preparing local runtime..." });
      const runtime = await ensureOllamaReady({
        baseUrl: this.getClient().baseUrl,
        runtimeDir: this.callbacks.getRuntimeDir(),
        allowInstall: true,
        signal: controller.signal,
        confirmInstall: async () => {
          const choice = await vscode.window.showInformationMessage(
            confirmInstallPrompt(),
            { modal: true },
            "Install and continue"
          );
          return choice === "Install and continue";
        },
        onProgress: (progress) => postProgress(progress),
      });
      if (!runtime.ok) {
        throw new OllamaError(
          runtime.action === "cancelled" ? "ABORTED" : "UNREACHABLE",
          runtime.error ?? "Could not start the local runtime."
        );
      }

      const client = this.getClient();
      const tags = await client.listTags();
      const existingNames = new Set(tags.map((t) => t.name));
      const normalizedExisting = buildNormalizedTagSet(existingNames);

      if (!hasOllamaTag(normalizedExisting, model.ollamaTag)) {
        postProgress({ status: "Downloading model...", label: "Downloading model..." });
        await client.pullModel(model.ollamaTag, (p) => postProgress(p), controller.signal);
        await this.callbacks.recordInstalledByUs(model.ollamaTag);
      }

      if (!hasOllamaTag(normalizedExisting, model.contextAlias)) {
        const safeAlias = resolveSafeAlias(
          model.contextAlias,
          existingNames,
          this.callbacks.getInstalledByUs()
        );

        postProgress({
          status: `Setting up ${Math.round(targetContext / 1024)}K coding copy...`,
          label: `Setting up ${Math.round(targetContext / 1024)}K coding copy...`,
        });

        const created = await client.createContextModel(model.ollamaTag, safeAlias, targetContext, {
          fixLateSystemMessage: true,
        });
        await this.callbacks.recordInstalledByUs(created.alias);
        await this.callbacks.setActiveModel(created.alias);
      } else {
        await this.callbacks.setActiveModel(model.contextAlias);
      }

      const activeAlias = this.callbacks.getActiveModel() ?? model.contextAlias;

      postProgress({
        status: "Running quick check...",
        label: "Running quick check...",
      });

      const check = await runPostInstallCheck(client, activeAlias, {
        numCtx: 4096,
        think: !this.getEffectiveFastMode(),
        signal: controller.signal,
      });
      this.checkResults.set(modelId, check);

      postProgress({
        status: check.ok ? "Ready to chat." : check.reason,
        percent: 100,
        done: true,
      });
      await this.refresh();

      if (check.ok) {
        await vscode.commands.executeCommand("abliteratedModels.openChat");
      }
    } catch (err) {
      const code = err instanceof OllamaError ? err.code : "ERROR";
      const detail = err instanceof Error ? err.message : String(err);
      const recovery = getRecoveryHint(code, detail);
      postProgress({
        status: detail,
        done: true,
        recovery: code === "ABORTED" ? undefined : recovery,
      });
      if (code !== "ABORTED") {
        void vscode.window.showErrorMessage(`Abliterated Models: ${detail}`);
      }
    } finally {
      this.activePulls.delete(modelId);
      this.pullLock.release(modelId);
    }
  }

  private handleCancelInstall(modelId: string): void {
    const controller = this.activePulls.get(modelId);
    if (controller) {
      controller.abort();
      this.activePulls.delete(modelId);
    }
  }

  private async handleSetupContext(modelId: string): Promise<void> {
    const model = this.findModel(modelId);
    if (!model) return;
    try {
      const runtime = await ensureOllamaReady({
        baseUrl: this.getClient().baseUrl,
        runtimeDir: this.callbacks.getRuntimeDir(),
        allowInstall: true,
        confirmInstall: async () => {
          const choice = await vscode.window.showInformationMessage(
            confirmInstallPrompt(),
            { modal: true },
            "Install and continue"
          );
          return choice === "Install and continue";
        },
      });
      if (!runtime.ok) {
        throw new Error(runtime.error ?? "Could not start the local runtime.");
      }
      const client = this.getClient();
      const tags = await client.listTags();
      const existingNames = new Set(tags.map((t) => t.name));
      const safeAlias = resolveSafeAlias(
        model.contextAlias,
        existingNames,
        this.callbacks.getInstalledByUs()
      );
      const raw = await detectSystemInfo();
      const machine = applyHardwareOverride(normalizeMachine(raw), this.hardwareOverride);
      const { ranked } = pickModels(machine, [model], this.contextChoice);
      const targetContext = ranked[0]?.targetContext ?? this.getDefaultContext() ?? DEFAULT_TARGET_CONTEXT;

      const created = await client.createContextModel(model.ollamaTag, safeAlias, targetContext, {
        fixLateSystemMessage: true,
      });
      await this.callbacks.recordInstalledByUs(created.alias);
      await this.callbacks.setActiveModel(created.alias);
      await this.refresh();
      await vscode.commands.executeCommand("abliteratedModels.openChat");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      void vscode.window.showErrorMessage(`Could not set up model: ${msg}`);
    }
  }

  private async handleCheckCatalogModel(modelId: string): Promise<void> {
    const model = this.findModel(modelId);
    if (!model) return;
    const client = this.getClient();
    const tags = await client.listTags().catch(() => []);
    const normalizedTags = buildNormalizedTagSet(tags.map((t) => t.name));
    const targetName = hasOllamaTag(normalizedTags, model.contextAlias)
      ? model.contextAlias
      : model.ollamaTag;
    const result = await runPostInstallCheck(client, targetName, {
      numCtx: 4096,
      think: !this.getEffectiveFastMode(),
      testLateSystemMessage: true,
    });
    this.checkResults.set(modelId, result);
    this.lastAnyCheck = result;
    await this.refresh();
  }

  async handleCheckAnyModel(modelName: string): Promise<CheckResult> {
    const result = await runPostInstallCheck(this.getClient(), modelName, {
      numCtx: 4096,
      think: !this.getEffectiveFastMode(),
      testLateSystemMessage: true,
    });
    this.lastAnyCheck = result;
    await this.refresh();
    return result;
  }

  async handleWarmUpModel(modelName: string): Promise<void> {
    try {
      await this.getClient().warmUpModel(modelName, "10m");
      void vscode.window.showInformationMessage(`Warmed up ${modelName} in memory (10m keep-alive).`);
      await this.refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      void vscode.window.showErrorMessage(`Could not warm up ${modelName}: ${msg}`);
    }
  }

  private async handleUnloadModel(modelName: string): Promise<void> {
    try {
      await this.getClient().unloadModel(modelName);
      void vscode.window.showInformationMessage(`Unloaded ${modelName} from memory.`);
      await this.refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      void vscode.window.showErrorMessage(`Could not unload ${modelName}: ${msg}`);
    }
  }

  private async handleCleanOrphans(): Promise<void> {
    const orphans = this.lastOrphans;
    if (!orphans || !orphans.hasIssues) {
      void vscode.window.showInformationMessage("No stale or orphaned managed models found.");
      return;
    }
    for (const stale of orphans.staleTrackedNames) {
      await this.callbacks.removeInstalledByUs(stale);
    }
    void vscode.window.showInformationMessage(
      `Cleaned ${orphans.staleTrackedNames.length} stale tracked entry(s).`
    );
    await this.refresh();
  }

  private async handleCompareModels(leftId: string, rightId: string): Promise<void> {
    if (!this.view) return;
    const catalog = this.loadCatalog();
    const left = catalog.find((m) => m.id === leftId);
    const right = catalog.find((m) => m.id === rightId);
    if (!left || !right) return;
    const machine = this.lastMachine ?? normalizeMachine(await detectSystemInfo());
    const cmp = compareTwoModels(left, right, machine, this.getDefaultContext() || DEFAULT_TARGET_CONTEXT);
    await this.view.webview.postMessage({
      type: "compareResult",
      lines: cmp.lines,
    });
  }

  private async handleRemove(modelId: string): Promise<void> {
    const model = this.findModel(modelId);
    if (!model) return;

    const installedByUs = this.callbacks.getInstalledByUs();
    const toDelete = [model.contextAlias, model.ollamaTag].filter((n) => installedByUs.has(n));
    if (toDelete.length === 0) {
      void vscode.window.showWarningMessage(
        "This model was not installed by Abliterated Models, so it will not be deleted."
      );
      return;
    }

    const answer = await vscode.window.showWarningMessage(
      `Remove ${model.name} (${formatGb(model.fileBytes)} freed)? Only models installed by this extension will be deleted.`,
      { modal: true },
      "Remove"
    );
    if (answer !== "Remove") return;

    const client = this.getClient();
    const removed: string[] = [];
    for (const name of toDelete) {
      try {
        await client.deleteInstalledModel(name, installedByUs);
        await this.callbacks.removeInstalledByUs(name);
        removed.push(name);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        void vscode.window.showErrorMessage(`Could not remove ${name}: ${msg}`);
      }
    }

    if (removed.length > 0) {
      void vscode.window.showInformationMessage(
        `Removed ${removed.join(", ")} (freed about ${formatGb(model.fileBytes)}).`
      );
      await this.refresh();
    }
  }

  public async copyModelfileToClipboard(preset: SystemPromptPresetId = "concise-coder"): Promise<void> {
    const machine = this.lastMachine ?? normalizeMachine(await detectSystemInfo());
    const catalog = this.loadCatalog();
    const { recommended } = pickModels(machine, catalog, "auto", this.sortMode);
    const target = recommended?.model ?? catalog[0];
    if (!target) {
      void vscode.window.showInformationMessage("No catalog models available.");
      return;
    }
    const content = buildModelfile(target, {
      numCtx: recommended?.targetContext ?? target.recommendedContext,
      systemPromptPreset: preset,
    });
    await vscode.env.clipboard.writeText(content);
    void vscode.window.showInformationMessage(`Copied reproducible Modelfile for ${target.name}.`);
  }

  public async copySetupScriptToClipboard(): Promise<void> {
    const machine = this.lastMachine ?? normalizeMachine(await detectSystemInfo());
    const catalog = this.loadCatalog();
    const { recommended } = pickModels(machine, catalog, "auto", this.sortMode);
    const target = recommended?.model ?? catalog[0];
    if (!target) {
      void vscode.window.showInformationMessage("No catalog models available.");
      return;
    }
    const script = buildOfflineSetupScript(target, {
      targetContext: recommended?.targetContext ?? target.recommendedContext,
      os: machine.os,
      ollamaBaseUrl: this.getClient().baseUrl,
    });
    await vscode.env.clipboard.writeText(script);
    void vscode.window.showInformationMessage(`Copied offline setup script for ${target.name} (${machine.os}).`);
  }

  public async copyOllamaEnvToClipboard(): Promise<void> {
    const machine = this.lastMachine ?? normalizeMachine(await detectSystemInfo());
    const env = buildOllamaEnvConfig(machine);
    await vscode.env.clipboard.writeText(env.snippet);
    void vscode.window.showInformationMessage(`Copied tuned Ollama env (${env.format}). ${env.restartHint}`);
  }

  public async copyAirgapManifestToClipboard(): Promise<void> {
    const machine = this.lastMachine ?? normalizeMachine(await detectSystemInfo());
    const catalog = this.loadCatalog();
    const { recommended } = pickModels(machine, catalog, "auto", this.sortMode);
    const target = recommended?.model ?? catalog[0];
    if (!target) {
      void vscode.window.showInformationMessage("No catalog models available.");
      return;
    }
    const manifest = buildAirgapManifest(target);
    await vscode.env.clipboard.writeText(JSON.stringify(manifest, null, 2));
    void vscode.window.showInformationMessage(`Copied air-gapped transfer manifest for ${target.name}.`);
  }

  async copySetupReportToClipboard(): Promise<string> {
    const machine = this.lastMachine ?? normalizeMachine(await detectSystemInfo());
    const diag =
      this.lastDiagnostics ??
      (await runSetupDiagnostics(
        this.getClient(),
        Boolean(vscode.extensions.getExtension("Ollama.ollama"))
      ));

    const report = formatSetupReport({
      extensionVersion: this.callbacks.extensionVersion,
      machine,
      ollamaRunning: diag.ollamaRunning,
      ollamaVersion: diag.ollamaVersion,
      ollamaExtensionInstalled: diag.ollamaExtensionInstalled,
      defaultContextTokens: this.getDefaultContext(),
      preferFastMode: this.getEffectiveFastMode(),
      installedModels: diag.modelAudits,
      lastCheckSummary: this.lastAnyCheck?.reason ?? null,
    });

    await vscode.env.clipboard.writeText(report);
    void vscode.window.showInformationMessage("Copied anonymized setup report to clipboard.");
    return report;
  }

  async exportComputerProfileToClipboard(): Promise<string> {
    const machine = this.lastMachine ?? normalizeMachine(await detectSystemInfo());
    const { profile, json } = exportComputerProfileJson(machine);
    await vscode.env.clipboard.writeText(json);
    void vscode.window.showInformationMessage(
      `Copied anonymized computer profile (${profile.id}.json) to clipboard.`
    );
    return json;
  }

  public buildHtml(webview: vscode.Webview, showAdvancedTools = false): string {
    const nonce = crypto.randomBytes(16).toString("hex");
    const advancedHtml = showAdvancedTools
      ? `
    <details id="diagDetails" class="drawer">
      <summary>Diagnostics &amp; Memory</summary>
      <div id="machineSummary" class="muted" style="margin-top:6px;"></div>
      <div id="workspaceHint" class="muted" style="margin-top:4px;"></div>
      <div id="diagChecklist" style="margin-top:6px;"></div>
      <div style="margin-top:8px;">
        <strong>Loaded in memory (/api/ps)</strong>
        <div id="runningList" class="muted" style="margin-top:4px;">None loaded.</div>
      </div>
      <div style="margin-top:8px;">
        <strong>Test any installed model</strong>
        <div class="row">
          <select id="anyModelSelect" aria-label="Select installed model to test"></select>
          <button class="secondary" id="checkAnyBtn">Test</button>
          <button class="secondary" id="warmUpBtn">Warm Up</button>
        </div>
        <div id="anyCheckResult" aria-live="polite"></div>
      </div>
      <div class="row" style="margin-top:8px;">
        <button class="secondary" id="copyReportBtn">Copy Setup Report</button>
        <button class="secondary" id="exportProfileBtn">Export Profile JSON</button>
        <button class="secondary" id="copyThinkingBtn">Copy thinkingLevels</button>
        <button class="secondary" id="cleanOrphansBtn">Clean Orphans</button>
        <button class="secondary" id="refreshBtn">Refresh</button>
      </div>
    </details>

    <details id="advDetails" class="drawer">
      <summary>Advanced</summary>
      <div class="row" style="margin-top:8px;">
        <label for="contextSelect" class="muted">Context size:</label>
        <select id="contextSelect" aria-label="Select coding context size">
          <option value="auto">Auto (best fit)</option>
          <option value="32768">32K</option>
          <option value="16384">16K</option>
          <option value="8192">8K</option>
        </select>
      </div>
      <div class="row">
        <label class="checkbox-label">
          <input type="checkbox" id="fastModeCheck" /> Fast coding mode
        </label>
      </div>
      <div class="box" style="margin-top:8px;">
        <strong>Compare two models</strong>
        <div class="row">
          <select id="cmpLeft" aria-label="First model to compare"></select>
          <select id="cmpRight" aria-label="Second model to compare"></select>
          <button class="secondary" id="compareBtn">Compare</button>
        </div>
        <div id="compareResult" class="muted" aria-live="polite" style="margin-top:6px;"></div>
      </div>
      <div style="margin-top:8px;">
        <strong>Prompts &amp; exports</strong>
        <div class="row">
          <select id="promptPresetSelect" aria-label="Coding system prompt preset"></select>
          <button class="secondary" id="copyPromptBtn">Copy Prompt</button>
        </div>
        <div class="row">
          <button class="secondary" id="copyModelfileBtn">Copy Modelfile</button>
          <button class="secondary" id="copySetupScriptBtn">Copy Setup Script</button>
          <button class="secondary" id="copyOllamaEnvBtn">Copy Ollama Env</button>
          <button class="secondary" id="copyAirgapBtn">Copy Air-Gap Manifest</button>
        </div>
      </div>
      <div style="margin-top:8px;">
        <strong>Hardware simulator</strong>
        <div class="row">
          <input id="simMemInput" type="number" step="1" min="1" aria-label="Simulated usable memory in GB" placeholder="Usable GB" />
          <input id="simDiskInput" type="number" step="1" min="0" aria-label="Simulated free disk in GB" placeholder="Free disk GB" />
          <button class="secondary" id="applySimBtn">Apply</button>
          <button class="secondary" id="resetSimBtn">Reset</button>
        </div>
        <div id="upgradeAdviceHint" class="muted" style="margin-top:4px;"></div>
      </div>
    </details>`
      : "";

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}';" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Abliterated Models</title>
  <style>
    *, *::before, *::after {
      box-sizing: border-box;
      min-width: 0;
    }
    html, body {
      margin: 0;
      padding: 12px;
      width: 100%;
      max-width: 100%;
      overflow-x: hidden;
      font-family: var(--vscode-font-family);
      color: var(--vscode-foreground);
      font-size: 13px;
      line-height: 1.45;
    }
    main, section, div, p, span, strong, code, pre, details, summary, button, input, select, label {
      max-width: 100%;
      overflow-wrap: anywhere;
      word-break: break-word;
    }
    pre {
      overflow-x: auto;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .hero {
      border: 1px solid var(--vscode-panel-border, var(--vscode-contrastBorder, transparent));
      border-radius: 6px;
      padding: 14px;
      margin-bottom: 10px;
      background: var(--vscode-sideBarSectionHeader-background);
    }
    .hero-title {
      font-size: 14px;
      font-weight: 600;
      margin: 0;
    }
    .hero-status {
      color: var(--vscode-descriptionForeground);
      font-size: 12px;
      margin-top: 4px;
    }
    .box {
      border: 1px solid var(--vscode-panel-border, var(--vscode-contrastBorder));
      border-radius: 6px;
      padding: 10px;
      margin-bottom: 8px;
    }
    .muted {
      color: var(--vscode-descriptionForeground);
      font-size: 12px;
    }
    .row {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
      margin-top: 8px;
      align-items: center;
      width: 100%;
    }
    button {
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
      border: 1px solid var(--vscode-contrastBorder, transparent);
      border-radius: 4px;
      padding: 6px 10px;
      cursor: pointer;
      font-size: 12px;
      white-space: normal;
      text-align: center;
    }
    button.primary {
      width: 100%;
      padding: 8px 12px;
      font-weight: 600;
      font-size: 13px;
      margin-top: 12px;
    }
    button:hover {
      background: var(--vscode-button-hoverBackground);
    }
    button:focus-visible, input:focus-visible, select:focus-visible, summary:focus-visible {
      outline: 2px solid var(--vscode-focusBorder);
      outline-offset: 1px;
    }
    button.secondary {
      background: var(--vscode-button-secondaryBackground);
      color: var(--vscode-button-secondaryForeground);
    }
    button.link-btn {
      background: transparent;
      color: var(--vscode-descriptionForeground);
      border: none;
      padding: 2px 0;
      font-size: 12px;
      text-align: left;
    }
    button.link-btn:hover {
      background: transparent;
      color: var(--vscode-foreground);
      text-decoration: underline;
    }
    .quiet-footer {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: center;
      margin-top: 4px;
      padding: 0 2px;
    }
    .picker-panel {
      margin-top: 10px;
    }
    .model-item {
      border: 1px solid var(--vscode-panel-border, var(--vscode-contrastBorder));
      border-radius: 6px;
      padding: 10px;
      margin-bottom: 8px;
    }
    .model-item-title {
      font-weight: 600;
      font-size: 12px;
    }
    input, select {
      background: var(--vscode-input-background);
      color: var(--vscode-input-foreground);
      border: 1px solid var(--vscode-input-border, var(--vscode-contrastBorder));
      border-radius: 4px;
      padding: 4px 6px;
      font-size: 12px;
      width: 100%;
    }
    input[type="checkbox"] {
      width: auto;
      margin-right: 6px;
    }
    .checkbox-label {
      display: flex;
      align-items: center;
      font-size: 12px;
      cursor: pointer;
    }
    details.drawer {
      border: 1px solid var(--vscode-panel-border, var(--vscode-contrastBorder));
      border-radius: 6px;
      padding: 8px;
      margin-top: 10px;
    }
    summary {
      cursor: pointer;
      font-weight: 600;
      font-size: 12px;
      user-select: none;
    }
    .progress-note {
      margin-top: 8px;
      font-size: 12px;
      color: var(--vscode-descriptionForeground);
    }
    .check-pass {
      color: #89d185;
      font-size: 12px;
      margin-top: 6px;
    }
    .check-fail {
      color: #f48771;
      font-size: 12px;
      margin-top: 6px;
    }
  </style>
</head>
<body>
  <main role="main" aria-label="Abliterated Models">
    <section id="heroCard" class="hero" role="region" aria-label="Active model">
      <div id="heroContent" aria-live="polite">
        <div class="hero-status">Checking your setup...</div>
      </div>
    </section>

    <div class="quiet-footer">
      <button class="link-btn" id="togglePickerBtn" aria-expanded="false" aria-controls="switchModelPanel">Switch model</button>
      <button class="link-btn" id="openSettingsBtn">Settings</button>
    </div>

    <section id="switchModelPanel" class="picker-panel" style="display:none;" aria-label="Switch model">
      <div id="modelList"></div>
    </section>
${advancedHtml}
  </main>

  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();
    const progressMap = {};
    let currentState = null;
    let pickerOpen = false;

    function esc(str) {
      return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }

    function bind(id, event, fn) {
      const el = document.getElementById(id);
      if (el) el[event] = fn;
    }

    bind("installOllamaExtBtn", "onclick", () => vscode.postMessage({ type: "installOllamaExtension" }));
    bind("openSettingsBtn", "onclick", () => vscode.postMessage({ type: "openSettings" }));
    bind("togglePickerBtn", "onclick", () => {
      pickerOpen = !pickerOpen;
      const panel = document.getElementById("switchModelPanel");
      const btn = document.getElementById("togglePickerBtn");
      if (panel) panel.style.display = pickerOpen ? "block" : "none";
      if (btn) btn.setAttribute("aria-expanded", String(pickerOpen));
      if (pickerOpen) renderModels();
    });

    bind("refreshBtn", "onclick", () => vscode.postMessage({ type: "refresh" }));
    bind("copyReportBtn", "onclick", () => vscode.postMessage({ type: "copySetupReport" }));
    bind("exportProfileBtn", "onclick", () => vscode.postMessage({ type: "exportProfile" }));
    bind("copyThinkingBtn", "onclick", () => vscode.postMessage({ type: "copyThinkingSnippet" }));
    bind("copyPromptBtn", "onclick", () => {
      const el = document.getElementById("promptPresetSelect");
      if (el) vscode.postMessage({ type: "copySystemPrompt", cliCommand: el.value });
    });
    bind("copyModelfileBtn", "onclick", () => {
      const el = document.getElementById("promptPresetSelect");
      if (el) vscode.postMessage({ type: "copyModelfile", cliCommand: el.value });
    });
    bind("copySetupScriptBtn", "onclick", () => vscode.postMessage({ type: "copySetupScript" }));
    bind("copyOllamaEnvBtn", "onclick", () => vscode.postMessage({ type: "copyOllamaEnv" }));
    bind("copyAirgapBtn", "onclick", () => vscode.postMessage({ type: "copyAirgapManifest" }));
    bind("cleanOrphansBtn", "onclick", () => vscode.postMessage({ type: "cleanOrphans" }));
    bind("compareBtn", "onclick", () => {
      const left = document.getElementById("cmpLeft");
      const right = document.getElementById("cmpRight");
      if (left && right && left.value && right.value) {
        vscode.postMessage({ type: "compareModels", leftId: left.value, rightId: right.value });
      }
    });
    bind("contextSelect", "onchange", (e) => {
      vscode.postMessage({ type: "setContextChoice", contextChoice: e.target.value });
    });
    bind("fastModeCheck", "onchange", (e) => {
      vscode.postMessage({ type: "setFastMode", fastMode: e.target.checked });
    });
    bind("applySimBtn", "onclick", () => {
      const memEl = document.getElementById("simMemInput");
      const diskEl = document.getElementById("simDiskInput");
      const mem = Number(memEl ? memEl.value : "");
      const disk = Number(diskEl ? diskEl.value : "");
      vscode.postMessage({
        type: "setHardwareOverride",
        usableMemoryGb: Number.isFinite(mem) && mem > 0 ? mem : null,
        freeDiskGb: Number.isFinite(disk) && disk >= 0 && diskEl && diskEl.value !== "" ? disk : null,
      });
    });
    bind("resetSimBtn", "onclick", () => {
      const memEl = document.getElementById("simMemInput");
      const diskEl = document.getElementById("simDiskInput");
      if (memEl) memEl.value = "";
      if (diskEl) diskEl.value = "";
      vscode.postMessage({ type: "resetHardwareOverride" });
    });
    bind("checkAnyBtn", "onclick", () => {
      const el = document.getElementById("anyModelSelect");
      if (el && el.value) vscode.postMessage({ type: "checkAnyModel", modelName: el.value });
    });
    bind("warmUpBtn", "onclick", () => {
      const el = document.getElementById("anyModelSelect");
      if (el && el.value) vscode.postMessage({ type: "warmUpModel", modelName: el.value });
    });

    function renderHero() {
      const heroCard = document.getElementById("heroCard");
      const hero = document.getElementById("heroContent");
      if (!heroCard || !hero || !currentState) return;

      heroCard.style.display = "block";

      const rec = currentState.recommended;
      const status = currentState.heroStatus;
      const device = currentState.shortMachineLabel || "this machine";
      const runtimeReady = Boolean(currentState.diagnostics.ollamaRunning);

      if (!rec || status === "no-fit") {
        hero.innerHTML =
          '<div class="hero-title">No model fits right now</div>' +
          '<div class="hero-status">Free up disk space or pick a smaller model below.</div>';
        return;
      }

      const p = progressMap[rec.id];
      let statusLine = "Best fit for " + device + ", " + rec.downloadSizeLabel;
      if (!runtimeReady) {
        statusLine = "Best fit for " + device + ". One click sets up the local runtime and model.";
      } else if (status === "ready") {
        statusLine = "Ready on " + device;
      } else if (status === "needs-context") {
        statusLine = "Downloaded on " + device + ". Finish quick setup to start.";
      }

      let html =
        '<div class="hero-title">' + esc(rec.name) + "</div>" +
        '<div class="hero-status">' + esc(statusLine) + "</div>";

      if (p && (!p.done || p.recovery)) {
        html += '<div class="progress-note">' + esc(p.label || p.status) + "</div>";
      }

      html += '<div id="heroActions"></div>';
      hero.innerHTML = html;

      const actions = document.getElementById("heroActions");
      if (!actions) return;

      if (p && !p.done) {
        const cancelBtn = document.createElement("button");
        cancelBtn.className = "secondary primary";
        cancelBtn.textContent = "Cancel";
        cancelBtn.onclick = () => vscode.postMessage({ type: "cancelInstall", modelId: rec.id });
        actions.appendChild(cancelBtn);
      } else if (p && p.recovery) {
        const fixBtn = document.createElement("button");
        fixBtn.className = "primary";
        fixBtn.textContent = p.recovery.actionLabel || "Retry";
        fixBtn.onclick = () => {
          if (p.recovery.action === "open-ollama") {
            vscode.postMessage({ type: "openOllamaSite" });
          } else if (p.recovery.action === "copy-cli") {
            vscode.postMessage({ type: "copyCli", cliCommand: "ollama pull " + rec.ollamaTag });
          } else {
            progressMap[rec.id] = { status: "Retrying...", done: false };
            renderHero();
            vscode.postMessage({ type: "oneClickSetup", modelId: rec.id });
          }
        };
        actions.appendChild(fixBtn);
      } else if (runtimeReady && status === "ready") {
        const chatBtn = document.createElement("button");
        chatBtn.className = "primary";
        chatBtn.textContent = "Open Chat";
        chatBtn.onclick = () => vscode.postMessage({ type: "openChat" });
        actions.appendChild(chatBtn);
      } else if (runtimeReady && status === "needs-context") {
        const finishBtn = document.createElement("button");
        finishBtn.className = "primary";
        finishBtn.textContent = "Finish Setup (Instant)";
        finishBtn.onclick = () => {
          progressMap[rec.id] = { status: "Finishing setup...", done: false };
          renderHero();
          vscode.postMessage({ type: "setupContext", modelId: rec.id });
        };
        actions.appendChild(finishBtn);
      } else {
        const setupBtn = document.createElement("button");
        setupBtn.className = "primary";
        setupBtn.textContent = "1-Click Install & Start";
        setupBtn.onclick = () => {
          progressMap[rec.id] = { status: "Starting download...", done: false };
          renderHero();
          vscode.postMessage({ type: "oneClickSetup", modelId: rec.id });
        };
        actions.appendChild(setupBtn);
      }
    }

    function renderModels() {
      if (!currentState) return;
      const list = document.getElementById("modelList");
      if (!list) return;
      list.innerHTML = "";

      const cmpLeft = document.getElementById("cmpLeft");
      const cmpRight = document.getElementById("cmpRight");
      if (cmpLeft && cmpRight && cmpLeft.options.length === 0 && currentState.models.length > 0) {
        const opts = currentState.models
          .map((m) => '<option value="' + esc(m.id) + '">' + esc(m.name) + "</option>")
          .join("");
        cmpLeft.innerHTML = opts;
        cmpRight.innerHTML = opts;
        if (currentState.models.length > 1) cmpRight.selectedIndex = 1;
      }

      for (const m of currentState.models) {
        const card = document.createElement("div");
        card.className = "model-item";

        const meta = m.contextReady
          ? (m.isActive ? "Active" : "Installed") + " | " + m.downloadSizeLabel
          : m.ratingLabel + " | " + m.downloadSizeLabel;

        card.innerHTML =
          '<div class="model-item-title">' + esc(m.name) + "</div>" +
          '<div class="muted" style="margin-top:2px;">' + esc(meta) + "</div>" +
          '<div class="row"></div>';

        const row = card.querySelector(".row");
        if (row) {
          if (m.contextReady) {
            const btn = document.createElement("button");
            btn.textContent = m.isActive ? "Open Chat" : "Use Model";
            btn.onclick = () => {
              if (m.isActive) {
                vscode.postMessage({ type: "openChat" });
              } else {
                vscode.postMessage({ type: "useModel", modelName: m.contextAlias });
              }
            };
            row.appendChild(btn);
          } else if (m.installed) {
            const btn = document.createElement("button");
            btn.textContent = "Finish Setup";
            btn.onclick = () => vscode.postMessage({ type: "setupContext", modelId: m.id });
            row.appendChild(btn);
          } else if (m.rating !== "too-big") {
            const btn = document.createElement("button");
            btn.textContent = "Install (" + m.downloadSizeLabel + ")";
            btn.onclick = () => vscode.postMessage({ type: "oneClickSetup", modelId: m.id });
            row.appendChild(btn);
          }

          if (m.canRemove) {
            const rm = document.createElement("button");
            rm.className = "secondary";
            rm.textContent = "Remove";
            rm.onclick = () => vscode.postMessage({ type: "remove", modelId: m.id });
            row.appendChild(rm);
          }
        }

        list.appendChild(card);
      }
    }

    function renderDiagnostics() {
      if (!currentState || !currentState.showAdvancedTools) return;
      const d = currentState.diagnostics;
      const ms = document.getElementById("machineSummary");
      if (ms) ms.textContent = currentState.machineSummary;
      const wh = document.getElementById("workspaceHint");
      if (wh) wh.textContent = currentState.workspaceHint || "";

      const checks = [
        "Ollama server: " + (d.ollamaRunning ? "Running (v" + d.ollamaVersion + ")" : "Not running"),
        "Ollama.ollama extension (optional): " + (d.ollamaExtensionInstalled ? "Installed" : "Not installed"),
      ];
      if (d.ollamaVersionWarning) checks.push("Warning: " + d.ollamaVersionWarning);
      if (d.urlWarning) checks.push("Privacy warning: " + d.urlWarning);
      if (d.remoteHint) checks.push("Remote hint: " + d.remoteHint);
      if (d.managedStorageSummary) checks.push(d.managedStorageSummary);
      if (d.fileBudgetMessage) checks.push(d.fileBudgetMessage);
      if (d.memoryConflictMessage) checks.push("Memory conflict: " + d.memoryConflictMessage);
      if (d.orphans && d.orphans.hasIssues) checks.push("Storage hygiene: " + d.orphans.summary);
      if (d.daemonStartSummary) checks.push("Start Ollama: " + d.daemonStartSummary);
      if (d.driftSummary) checks.push(d.driftSummary);
      if (d.runtimeParamsHint) checks.push("Runtime tuning: " + d.runtimeParamsHint);
      if (d.headroomSummary) checks.push(d.headroomSummary);
      if (d.cleanupSummary) checks.push("Cleanup plan: " + d.cleanupSummary);
      if (d.lastCheckAdvice) checks.push("Tool check tip: " + d.lastCheckAdvice);

      const upgEl = document.getElementById("upgradeAdviceHint");
      if (upgEl) upgEl.textContent = d.upgradeAdviceSummary || "";

      const pSel = document.getElementById("promptPresetSelect");
      if (pSel && Array.isArray(d.systemPrompts) && pSel.options.length === 0) {
        pSel.innerHTML = d.systemPrompts
          .map((p) => '<option value="' + esc(p.id) + '">' + esc(p.label) + "</option>")
          .join("");
      }

      for (const a of d.modelAudits) {
        if (a.warnings.length > 0) {
          checks.push(a.name + ": " + a.warnings.join(", "));
        }
      }

      const checklist = document.getElementById("diagChecklist");
      if (checklist) {
        checklist.innerHTML = checks.map((c) => '<div class="muted">- ' + esc(c) + "</div>").join("");
      }

      const runList = document.getElementById("runningList");
      if (runList) {
        if (d.runningModels.length === 0) {
          runList.textContent = "No models currently loaded in memory.";
        } else {
          runList.innerHTML = "";
          for (const r of d.runningModels) {
            const div = document.createElement("div");
            div.className = "row";
            div.innerHTML =
              '<span class="muted">' +
              esc(r.name + " (" + r.sizeLabel + ", " + r.offloadLabel + (r.contextLength ? ", ctx " + r.contextLength : "") + ")") +
              "</span>";
            const btn = document.createElement("button");
            btn.className = "secondary";
            btn.textContent = "Unload";
            btn.onclick = () => vscode.postMessage({ type: "unloadModel", modelName: r.name });
            div.appendChild(btn);
            runList.appendChild(div);
          }
        }
      }

      const sel = document.getElementById("anyModelSelect");
      if (sel) {
        sel.innerHTML = d.installedNames.length
          ? d.installedNames.map((n) => '<option value="' + esc(n) + '">' + esc(n) + "</option>").join("")
          : '<option value="">No local models</option>';
      }

      const anyRes = document.getElementById("anyCheckResult");
      if (anyRes && currentState.lastAnyCheck) {
        anyRes.innerHTML =
          '<div class="' +
          (currentState.lastAnyCheck.ok ? "check-pass" : "check-fail") +
          '">' +
          esc(currentState.lastAnyCheck.modelName + ": " + currentState.lastAnyCheck.reason) +
          "</div>";
      }
    }

    function renderAll() {
      if (!currentState) return;
      const d = currentState.diagnostics;
      const ctxSel = document.getElementById("contextSelect");
      if (ctxSel) ctxSel.value = currentState.contextChoice;
      const fastChk = document.getElementById("fastModeCheck");
      if (fastChk) fastChk.checked = currentState.fastMode;

      renderHero();
      if (pickerOpen || currentState.showAdvancedTools) {
        renderModels();
      }
      renderDiagnostics();
    }

    window.addEventListener("message", (event) => {
      const msg = event.data;
      if (msg.type === "state") {
        currentState = msg.payload;
        renderAll();
      } else if (msg.type === "pullProgress") {
        progressMap[msg.modelId] = msg.progress;
        renderHero();
      } else if (msg.type === "compareResult") {
        const el = document.getElementById("compareResult");
        if (el) {
          el.innerHTML = msg.lines.map((l) => "<div>" + esc(l) + "</div>").join("");
        }
      }
    });

    vscode.postMessage({ type: "refresh" });
  </script>
</body>
</html>`;
  }
}
