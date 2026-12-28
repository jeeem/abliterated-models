export interface OllamaVersionCheck {
  version: string;
  parsed: [number, number, number] | null;
  meetsRecommended: boolean;
  minimumRecommended: string;
  message: string;
}

export const MIN_RECOMMENDED_OLLAMA = "0.17.6";

export function parseSemver(version: string): [number, number, number] | null {
  const match = version.trim().match(/^v?(\d+)\.(\d+)\.(\d+)/);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

export function compareSemver(a: [number, number, number], b: [number, number, number]): number {
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}

export function checkOllamaVersion(version: string): OllamaVersionCheck {
  const parsed = parseSemver(version);
  const minParsed = parseSemver(MIN_RECOMMENDED_OLLAMA)!;

  if (!parsed) {
    return {
      version,
      parsed: null,
      meetsRecommended: false,
      minimumRecommended: MIN_RECOMMENDED_OLLAMA,
      message: `Could not parse Ollama version "${version}". Recommended version is ${MIN_RECOMMENDED_OLLAMA} or newer.`,
    };
  }

  const ok = compareSemver(parsed, minParsed) >= 0;
  return {
    version,
    parsed,
    meetsRecommended: ok,
    minimumRecommended: MIN_RECOMMENDED_OLLAMA,
    message: ok
      ? `Ollama ${version} meets the recommended ${MIN_RECOMMENDED_OLLAMA}+ version.`
      : `Ollama ${version} is older than recommended ${MIN_RECOMMENDED_OLLAMA}. Update from ollama.com for full tool metadata support.`,
  };
}
