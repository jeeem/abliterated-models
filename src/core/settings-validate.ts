import { validateOllamaBaseUrl } from "./url-guard";

export interface NormalizedExtensionSettings {
  ollamaBaseUrl: string;
  defaultContextTokens: 8192 | 16384 | 32768;
  preferFastMode: boolean;
  showStatusBarItem: boolean;
  showAdvancedTools: boolean;
  chatIncludeActiveFile: boolean;
  chatAllowFileEdits: boolean;
  chatEnableThinking: boolean;
}

export interface SettingsValidationResult {
  settings: NormalizedExtensionSettings;
  warnings: string[];
  hadCorrections: boolean;
}

const ALLOWED_CTX: readonly (8192 | 16384 | 32768)[] = [8192, 16384, 32768];
const DEFAULT_URL = "http://127.0.0.1:11434";

function nearestContext(value: number): 8192 | 16384 | 32768 {
  let best: 8192 | 16384 | 32768 = 32768;
  let bestDist = Infinity;
  for (const tier of ALLOWED_CTX) {
    const dist = Math.abs(tier - value);
    if (dist < bestDist) {
      bestDist = dist;
      best = tier;
    }
  }
  return best;
}

function readNestedChatSetting(
  input: Record<string, unknown>,
  flatKey: string,
  nestedKey: string
): unknown {
  if (input[flatKey] !== undefined) return input[flatKey];
  const dotted = `chat.${nestedKey}`;
  if (input[dotted] !== undefined) return input[dotted];
  const chatObj = input.chat;
  if (chatObj && typeof chatObj === "object") {
    const val = (chatObj as Record<string, unknown>)[nestedKey];
    if (val !== undefined) return val;
  }
  return undefined;
}

/**
 * Validates and normalizes abliteratedModels.* user settings so malformed settings.json never breaks activation.
 */
export function validateExtensionSettings(raw: Record<string, unknown> | null | undefined): SettingsValidationResult {
  const input = raw && typeof raw === "object" ? raw : {};
  const warnings: string[] = [];

  // 1. ollamaBaseUrl
  let ollamaBaseUrl = DEFAULT_URL;
  if (typeof input.ollamaBaseUrl === "string" && input.ollamaBaseUrl.trim() !== "") {
    const check = validateOllamaBaseUrl(input.ollamaBaseUrl);
    if (check.valid && check.normalizedUrl) {
      ollamaBaseUrl = check.normalizedUrl;
      if (check.warning) warnings.push(check.warning);
    } else {
      warnings.push(`Invalid ollamaBaseUrl ignored; fell back to ${DEFAULT_URL}.`);
    }
  } else if (input.ollamaBaseUrl !== undefined) {
    warnings.push(`Non-string ollamaBaseUrl ignored; fell back to ${DEFAULT_URL}.`);
  }

  // 2. defaultContextTokens
  let defaultContextTokens: 8192 | 16384 | 32768 = 32768;
  if (typeof input.defaultContextTokens === "number" && Number.isFinite(input.defaultContextTokens)) {
    if (ALLOWED_CTX.includes(input.defaultContextTokens as 8192 | 16384 | 32768)) {
      defaultContextTokens = input.defaultContextTokens as 8192 | 16384 | 32768;
    } else {
      defaultContextTokens = nearestContext(input.defaultContextTokens);
      warnings.push(`Unsupported defaultContextTokens (${input.defaultContextTokens}) clamped to ${defaultContextTokens}.`);
    }
  } else if (input.defaultContextTokens !== undefined) {
    warnings.push("Non-numeric defaultContextTokens ignored; fell back to 32768.");
  }

  // 3. preferFastMode
  let preferFastMode = false;
  if (typeof input.preferFastMode === "boolean") {
    preferFastMode = input.preferFastMode;
  } else if (input.preferFastMode !== undefined) {
    warnings.push("Non-boolean preferFastMode ignored; fell back to false.");
  }

  // 4. showStatusBarItem
  let showStatusBarItem = true;
  if (typeof input.showStatusBarItem === "boolean") {
    showStatusBarItem = input.showStatusBarItem;
  } else if (input.showStatusBarItem !== undefined) {
    warnings.push("Non-boolean showStatusBarItem ignored; fell back to true.");
  }

  // 5. showAdvancedTools
  let showAdvancedTools = false;
  if (typeof input.showAdvancedTools === "boolean") {
    showAdvancedTools = input.showAdvancedTools;
  } else if (input.showAdvancedTools !== undefined) {
    warnings.push("Non-boolean showAdvancedTools ignored; fell back to false.");
  }

  // 6. chat.includeActiveFile
  let chatIncludeActiveFile = true;
  const rawIncludeActive = readNestedChatSetting(input, "chatIncludeActiveFile", "includeActiveFile");
  if (typeof rawIncludeActive === "boolean") {
    chatIncludeActiveFile = rawIncludeActive;
  } else if (rawIncludeActive !== undefined) {
    warnings.push("Non-boolean chat.includeActiveFile ignored; fell back to true.");
  }

  // 7. chat.allowFileEdits
  let chatAllowFileEdits = true;
  const rawAllowEdits = readNestedChatSetting(input, "chatAllowFileEdits", "allowFileEdits");
  if (typeof rawAllowEdits === "boolean") {
    chatAllowFileEdits = rawAllowEdits;
  } else if (rawAllowEdits !== undefined) {
    warnings.push("Non-boolean chat.allowFileEdits ignored; fell back to true.");
  }

  // 8. chat.enableThinking
  let chatEnableThinking = false;
  const rawEnableThinking = readNestedChatSetting(input, "chatEnableThinking", "enableThinking");
  if (typeof rawEnableThinking === "boolean") {
    chatEnableThinking = rawEnableThinking;
  } else if (rawEnableThinking !== undefined) {
    warnings.push("Non-boolean chat.enableThinking ignored; fell back to false.");
  }

  return {
    settings: {
      ollamaBaseUrl,
      defaultContextTokens,
      preferFastMode,
      showStatusBarItem,
      showAdvancedTools,
      chatIncludeActiveFile,
      chatAllowFileEdits,
      chatEnableThinking,
    },
    warnings,
    hadCorrections: warnings.length > 0,
  };
}
