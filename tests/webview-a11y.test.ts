import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { describe, it } from "node:test";

const repoRoot = path.resolve(__dirname, "..", "..");

describe("webview accessibility, CSP hygiene, no horizontal scroll, and ultra-minimal default UI", () => {
  it("includes ARIA landmarks, aria-live, focus-visible, high-contrast borders, and no inline onclick handlers", () => {
    const panelSrc = fs.readFileSync(path.join(repoRoot, "src", "panel.ts"), "utf8");
    assert.ok(panelSrc.includes('role="main"'));
    assert.ok(panelSrc.includes('aria-live="polite"'));
    assert.ok(panelSrc.includes(":focus-visible"));
    assert.ok(panelSrc.includes("--vscode-contrastBorder"));
    assert.ok(panelSrc.includes("Content-Security-Policy"));
    assert.equal(/\sonclick\s*=/.test(panelSrc), false, "Inline onclick= HTML attributes violate strict CSP");
  });

  it("prevents horizontal scrolling at narrow sidebar widths", () => {
    const panelSrc = fs.readFileSync(path.join(repoRoot, "src", "panel.ts"), "utf8");
    assert.ok(panelSrc.includes("overflow-x: hidden"), "Expected overflow-x: hidden on html/body");
    assert.ok(panelSrc.includes("box-sizing: border-box"), "Expected box-sizing: border-box");
    assert.ok(panelSrc.includes("min-width: 0"), "Expected min-width: 0 on flex/box children");
    assert.ok(panelSrc.includes("overflow-wrap: anywhere"), "Expected overflow-wrap: anywhere for long tags");
    assert.equal(panelSrc.includes("white-space: nowrap"), false, "white-space: nowrap causes horizontal overflow in narrow sidebars");
  });

  it("keeps the default sidebar ultra-minimal and hides advanced drawers behind showAdvancedTools", () => {
    const panelSrc = fs.readFileSync(path.join(repoRoot, "src", "panel.ts"), "utf8");
    assert.ok(panelSrc.includes("buildHtml(webview: vscode.Webview, showAdvancedTools = false)"), "buildHtml should default showAdvancedTools to false");
    assert.ok(panelSrc.includes("const advancedHtml = showAdvancedTools"), "Advanced drawers must be gated behind showAdvancedTools");
    assert.ok(panelSrc.includes('id="openSettingsBtn"'), "Quiet Settings button should be present");
    assert.ok(panelSrc.includes('id="togglePickerBtn"'), "Quiet Switch model button should be present");
    assert.ok(panelSrc.includes("Open Chat"), "Ready hero CTA should be Open Chat");
    assert.ok(panelSrc.includes("1-Click Install & Start"), "Uninstalled hero CTA should be 1-Click Install & Start");

    const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, "package.json"), "utf8")) as {
      contributes?: {
        configuration?: {
          properties?: Record<string, { type: string; default: unknown }>;
        };
      };
    };
    const prop = pkg.contributes?.configuration?.properties?.["abliteratedModels.showAdvancedTools"];
    assert.ok(prop, "abliteratedModels.showAdvancedTools setting must be declared in package.json");
    assert.equal(prop.type, "boolean");
    assert.equal(prop.default, false);
  });

  it("keeps zero runtime dependencies in package.json", () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, "package.json"), "utf8")) as {
      dependencies?: Record<string, string>;
    };
    const depCount = pkg.dependencies ? Object.keys(pkg.dependencies).length : 0;
    assert.equal(depCount, 0, "Expected zero runtime dependencies");
  });
  it("posts an initial refresh handshake on load and refreshes on visibility change", () => {
    const panelSrc = fs.readFileSync(path.join(repoRoot, "src/panel.ts"), "utf8");
    assert.match(panelSrc, /vscode\.postMessage\(\{\s*type:\s*"refresh"\s*\}\)/);
    assert.match(panelSrc, /onDidChangeVisibility/);
  });
});
