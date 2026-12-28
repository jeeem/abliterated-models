import * as assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildNormalizedTagSet,
  formatShortMachineLabel,
  hasOllamaTag,
  normalizeOllamaTag,
  resolveHeroSelection,
} from "../src/core/tag-match";
import { validateExtensionSettings } from "../src/core/settings-validate";

const SAMPLE_CATALOG = [
  {
    id: "huihui-qwen3.5-9b-q4km",
    ollamaTag: "hf.co/mradermacher/Huihui-Qwen3.5-9B-abliterated-GGUF:Q4_K_M",
    contextAlias: "abliterated-huihui-qwen3.5-9b-32k",
  },
  {
    id: "huihui-qwen3.5-4b-q4km",
    ollamaTag: "hf.co/mradermacher/Huihui-Qwen3.5-4B-abliterated-GGUF:Q4_K_M",
    contextAlias: "abliterated-huihui-qwen3.5-4b-32k",
  },
];

describe("Ollama tag matching and hero state resolution", () => {
  it("normalizes :latest suffix and case cleanly", () => {
    assert.equal(
      normalizeOllamaTag("abliterated-huihui-qwen3.5-9b-32k:latest"),
      "abliterated-huihui-qwen3.5-9b-32k"
    );
    const set = buildNormalizedTagSet([
      "abliterated-huihui-qwen3.5-9b-32k:latest",
      "hf.co/mradermacher/Huihui-Qwen3.5-9B-abliterated-GGUF:Q4_K_M",
    ]);
    assert.equal(hasOllamaTag(set, "abliterated-huihui-qwen3.5-9b-32k"), true);
    assert.equal(hasOllamaTag(set, "abliterated-huihui-qwen3.5-9b-32k:latest"), true);
    assert.equal(
      hasOllamaTag(set, "HF.CO/mradermacher/Huihui-Qwen3.5-9B-abliterated-GGUF:q4_k_m"),
      true
    );
    assert.equal(hasOllamaTag(set, "abliterated-huihui-qwen3.5-4b-32k"), false);
  });

  it("treats Jimmy's M2 Mac state (:latest tag present, empty globalState) as Ready with zero install prompt", () => {
    const res = resolveHeroSelection({
      recommendedId: "huihui-qwen3.5-9b-q4km",
      catalog: SAMPLE_CATALOG,
      installedTags: [
        "abliterated-huihui-qwen3.5-9b-32k:latest",
        "hf.co/mradermacher/Huihui-Qwen3.5-9B-abliterated-GGUF:Q4_K_M",
      ],
      activeModel: undefined,
    });
    assert.equal(res.status, "ready");
    assert.equal(res.heroModelId, "huihui-qwen3.5-9b-q4km");
    assert.equal(res.autoDetectedActiveModel, "abliterated-huihui-qwen3.5-9b-32k");
  });

  it("treats any installed catalog coding alias as Ready even if it is not the default recommended model", () => {
    const res = resolveHeroSelection({
      recommendedId: "huihui-qwen3.5-9b-q4km",
      catalog: SAMPLE_CATALOG,
      installedTags: ["abliterated-huihui-qwen3.5-4b-32k:latest"],
      activeModel: "",
    });
    assert.equal(res.status, "ready");
    assert.equal(res.heroModelId, "huihui-qwen3.5-4b-q4km");
    assert.equal(res.autoDetectedActiveModel, "abliterated-huihui-qwen3.5-4b-32k");
  });

  it("enters needs-context when base weights are downloaded without the 32K alias", () => {
    const res = resolveHeroSelection({
      recommendedId: "huihui-qwen3.5-9b-q4km",
      catalog: SAMPLE_CATALOG,
      installedTags: ["hf.co/mradermacher/Huihui-Qwen3.5-9B-abliterated-GGUF:Q4_K_M"],
      activeModel: undefined,
    });
    assert.equal(res.status, "needs-context");
    assert.equal(res.heroModelId, "huihui-qwen3.5-9b-q4km");
    assert.equal(res.autoDetectedActiveModel, null);
  });

  it("enters not-installed when no catalog model is installed", () => {
    const res = resolveHeroSelection({
      recommendedId: "huihui-qwen3.5-9b-q4km",
      catalog: SAMPLE_CATALOG,
      installedTags: [],
      activeModel: undefined,
    });
    assert.equal(res.status, "not-installed");
    assert.equal(res.heroModelId, "huihui-qwen3.5-9b-q4km");
  });

  it("formats short friendly machine labels", () => {
    assert.equal(
      formatShortMachineLabel({ os: "macos", gpu: { vendor: "apple", name: "Apple M2", vramBytes: null, unifiedMemory: true } }),
      "Apple M2"
    );
    assert.equal(
      formatShortMachineLabel({ os: "macos", gpu: { vendor: "none", name: "Unknown", vramBytes: null, unifiedMemory: false } }),
      "your Mac"
    );
    assert.equal(
      formatShortMachineLabel({ os: "windows", gpu: { vendor: "none", name: "", vramBytes: null, unifiedMemory: false } }),
      "your PC"
    );
  });

  it("defaults showAdvancedTools to false and validates boolean values", () => {
    const def = validateExtensionSettings({});
    assert.equal(def.settings.showAdvancedTools, false);
    assert.equal(def.hadCorrections, false);

    const enabled = validateExtensionSettings({ showAdvancedTools: true });
    assert.equal(enabled.settings.showAdvancedTools, true);
    assert.equal(enabled.hadCorrections, false);

    const invalid = validateExtensionSettings({ showAdvancedTools: "yes" });
    assert.equal(invalid.settings.showAdvancedTools, false);
    assert.equal(invalid.hadCorrections, true);
  });
});
