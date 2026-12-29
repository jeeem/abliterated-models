import * as path from "node:path";
import * as vscode from "vscode";
import { runPostInstallCheck } from "./check";
import { normalizeMachine } from "./core/machine";
import { pickModels } from "./core/pick";
import { loadCatalogFromDir } from "./core/schema";
import { validateExtensionSettings } from "./core/settings-validate";
import { CodingTaskKind, routeCodingTask } from "./core/task-router";
import { detectSystemInfo } from "./detect";
import { OllamaClient } from "./ollama";
import { AbliteratedChatPanel } from "./chat-panel";
import { AbliteratedModelsViewProvider } from "./panel";

const INSTALLED_BY_US_KEY = "abliteratedModels.installedByUs";
const ACTIVE_MODEL_KEY = "abliteratedModels.activeModel";

export function activate(context: vscode.ExtensionContext): void {
  const catalogDir = path.join(context.extensionPath, "catalog", "models");
  const extensionVersion = (context.extension.packageJSON as { version?: string }).version ?? "0.8.0";

  const getValidatedSettings = () => {
    const cfg = vscode.workspace.getConfiguration("abliteratedModels");
    return validateExtensionSettings({
      ollamaBaseUrl: cfg.get("ollamaBaseUrl"),
      defaultContextTokens: cfg.get("defaultContextTokens"),
      preferFastMode: cfg.get("preferFastMode"),
      showStatusBarItem: cfg.get("showStatusBarItem"),
      showAdvancedTools: cfg.get("showAdvancedTools"),
    }).settings;
  };
  const getClient = () => new OllamaClient(getValidatedSettings().ollamaBaseUrl);
  const getDefaultContext = () => getValidatedSettings().defaultContextTokens;
  const getPreferFastMode = () => getValidatedSettings().preferFastMode;
  const getShowStatusBar = () => getValidatedSettings().showStatusBarItem;
  const getShowAdvancedTools = () => getValidatedSettings().showAdvancedTools;

  const getInstalledByUs = (): Set<string> => {
    const stored = context.globalState.get<string[]>(INSTALLED_BY_US_KEY, []);
    return new Set(stored);
  };

  const recordInstalledByUs = async (modelName: string): Promise<void> => {
    const set = getInstalledByUs();
    set.add(modelName);
    await context.globalState.update(INSTALLED_BY_US_KEY, Array.from(set));
  };

  const removeInstalledByUs = async (modelName: string): Promise<void> => {
    const set = getInstalledByUs();
    set.delete(modelName);
    await context.globalState.update(INSTALLED_BY_US_KEY, Array.from(set));
  };

  const statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusBar.command = "abliteratedModels.switchModel";
  statusBar.tooltip = "Switch active local abliterated model";

  const updateStatusBar = () => {
    if (!getShowStatusBar()) {
      statusBar.hide();
      return;
    }
    const active = context.globalState.get<string>(ACTIVE_MODEL_KEY);
    statusBar.text = active ? `$(hubot) ${active}` : "$(hubot) Abliterated Models";
    statusBar.show();
  };

  const setActiveModel = async (modelName: string): Promise<void> => {
    await context.globalState.update(ACTIVE_MODEL_KEY, modelName);
    updateStatusBar();
    AbliteratedChatPanel.notifyModelChanged(modelName);
  };

  const provider = new AbliteratedModelsViewProvider(
    context.extensionUri,
    () => loadCatalogFromDir(catalogDir),
    getClient,
    getDefaultContext,
    {
      extensionVersion,
      getInstalledByUs,
      recordInstalledByUs,
      removeInstalledByUs,
      getActiveModel: () => context.globalState.get<string>(ACTIVE_MODEL_KEY),
      setActiveModel,
      getPreferFastMode,
      getShowAdvancedTools,
      getRuntimeDir: () => path.join(context.globalStorageUri.fsPath, "ollama-runtime"),
    }
  );

  context.subscriptions.push(
    statusBar,
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration("abliteratedModels")) {
        updateStatusBar();
        void provider.refresh();
      }
    }),
    vscode.window.registerWebviewViewProvider(AbliteratedModelsViewProvider.viewType, provider),
    vscode.commands.registerCommand("abliteratedModels.refresh", async () => {
      await provider.refresh();
    }),
    vscode.commands.registerCommand("abliteratedModels.quickSetup", async () => {
      const machine = normalizeMachine(await detectSystemInfo());
      const { recommended } = pickModels(machine, loadCatalogFromDir(catalogDir), "auto");
      if (!recommended) {
        void vscode.window.showWarningMessage(
          "No catalog model fits this machine for coding right now."
        );
        return;
      }
      await provider.handleOneClickSetup(recommended.model.id);
    }),
    vscode.commands.registerCommand("abliteratedModels.switchModel", async () => {
      const client = getClient();
      try {
        const tags = await client.listTags();
        if (tags.length === 0) {
          void vscode.window.showInformationMessage(
            "No Ollama models installed yet. Open the Abliterated Models sidebar to install one."
          );
          return;
        }
        const picked = await vscode.window.showQuickPick(
          tags.map((t) => ({ label: t.name, description: t.details?.quantization_level ?? "" })),
          { placeHolder: "Select active Ollama model" }
        );
        if (picked) {
          await setActiveModel(picked.label);
          await provider.refresh();
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        void vscode.window.showErrorMessage(`Could not list Ollama models: ${msg}`);
      }
    }),
    vscode.commands.registerCommand("abliteratedModels.checkActiveModel", async () => {
      const active = context.globalState.get<string>(ACTIVE_MODEL_KEY);
      if (!active) {
        void vscode.window.showInformationMessage("No active model selected yet.");
        return;
      }
      const result = await runPostInstallCheck(getClient(), active, {
        numCtx: 4096,
        think: !getPreferFastMode(),
        testLateSystemMessage: true,
      });
      if (result.ok) {
        void vscode.window.showInformationMessage(result.reason);
      } else {
        void vscode.window.showWarningMessage(result.reason);
      }
    }),
    vscode.commands.registerCommand("abliteratedModels.checkInstalledModel", async () => {
      try {
        const tags = await getClient().listTags();
        if (tags.length === 0) {
          void vscode.window.showInformationMessage("No local Ollama models found.");
          return;
        }
        const picked = await vscode.window.showQuickPick(
          tags.map((t) => ({ label: t.name })),
          { placeHolder: "Pick any installed Ollama model to check for VS Code coding" }
        );
        if (!picked) return;
        const result = await provider.handleCheckAnyModel(picked.label);
        if (result.ok) {
          void vscode.window.showInformationMessage(result.reason);
        } else {
          void vscode.window.showWarningMessage(result.reason);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        void vscode.window.showErrorMessage(`Could not check model: ${msg}`);
      }
    }),
    vscode.commands.registerCommand("abliteratedModels.warmUpActiveModel", async () => {
      const active = context.globalState.get<string>(ACTIVE_MODEL_KEY);
      if (!active) {
        void vscode.window.showInformationMessage("No active model selected yet.");
        return;
      }
      await provider.handleWarmUpModel(active);
    }),
    vscode.commands.registerCommand("abliteratedModels.exportComputerProfile", async () => {
      await provider.exportComputerProfileToClipboard();
    }),
    vscode.commands.registerCommand("abliteratedModels.copySetupReport", async () => {
      await provider.copySetupReportToClipboard();
    }),
    vscode.commands.registerCommand("abliteratedModels.copyModelfile", async () => {
      await provider.copyModelfileToClipboard();
    }),
    vscode.commands.registerCommand("abliteratedModels.copySetupScript", async () => {
      await provider.copySetupScriptToClipboard();
    }),
    vscode.commands.registerCommand("abliteratedModels.copyOllamaEnv", async () => {
      await provider.copyOllamaEnvToClipboard();
    }),
    vscode.commands.registerCommand("abliteratedModels.copyAirgapManifest", async () => {
      await provider.copyAirgapManifestToClipboard();
    }),
    vscode.commands.registerCommand("abliteratedModels.routeCodingTask", async () => {
      const taskPick = await vscode.window.showQuickPick(
        [
          { label: "quick-edit", description: "Fast single-file edits" },
          { label: "refactor", description: "Multi-file structural changes" },
          { label: "test-gen", description: "Writing unit and integration tests" },
          { label: "explain", description: "Explaining code and architecture" },
          { label: "commit-msg", description: "Short commit message drafts" },
        ],
        { placeHolder: "Pick a coding task to route to your best installed local model" }
      );
      if (!taskPick) return;
      try {
        const tags = await getClient().listTags();
        const decision = routeCodingTask(
          taskPick.label as CodingTaskKind,
          tags.map((t) => ({ name: t.name, sizeBytes: t.size })),
          loadCatalogFromDir(catalogDir)
        );
        if (decision.selectedModelName) {
          await setActiveModel(decision.selectedModelName);
          await provider.refresh();
          void vscode.window.showInformationMessage(decision.reason);
        } else {
          void vscode.window.showInformationMessage(decision.reason);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        void vscode.window.showErrorMessage(`Could not route task: ${msg}`);
      }
    }),
    vscode.commands.registerCommand("abliteratedModels.openChat", async () => {
      await AbliteratedChatPanel.createOrShow({
        extensionUri: context.extensionUri,
        getClient,
        getDefaultContext,
        getActiveModel: () => context.globalState.get<string>(ACTIVE_MODEL_KEY),
        setActiveModel,
        getPreferFastMode,
        getRuntimeDir: () => path.join(context.globalStorageUri.fsPath, "ollama-runtime"),
      });
    }),
    vscode.commands.registerCommand("abliteratedModels.openVscodeChat", async () => {
      try {
        await vscode.commands.executeCommand("workbench.action.chat.open");
      } catch {
        try {
          await vscode.commands.executeCommand("workbench.panel.chat.view.copilot.focus");
        } catch {
          void vscode.window.showInformationMessage(
            "Open VS Code Chat (Cmd+Ctrl+I on Mac or Ctrl+Alt+I on Windows/Linux) and choose your local Ollama model."
          );
        }
      }
    })
  );

  updateStatusBar();
}

export function deactivate(): void {}
