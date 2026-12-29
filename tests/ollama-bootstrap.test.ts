import * as assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  installConfirmMessage,
  isAllowedOllamaDownloadUrl,
  linuxExtractCommands,
  ollamaAppCandidates,
  ollamaBinaryCandidates,
  parseSha256SumFile,
  pickReleaseAsset,
  planOllamaBootstrap,
  releaseAssetUrl,
  releaseChecksumUrl,
} from "../src/core/ollama-bootstrap";

describe("Ollama bootstrap planning", () => {
  it("uses a reachable local or remote server", () => {
    assert.equal(planOllamaBootstrap({ apiReachable: true, installed: false, isLocalUrl: true }).action, "use");
    assert.equal(planOllamaBootstrap({ apiReachable: true, installed: false, isLocalUrl: false }).action, "use");
  });

  it("starts Ollama when it is installed but not reachable", () => {
    const plan = planOllamaBootstrap({ apiReachable: false, installed: true, isLocalUrl: true });
    assert.equal(plan.action, "start");
  });

  it("installs Ollama on a fresh local machine", () => {
    const plan = planOllamaBootstrap({ apiReachable: false, installed: false, isLocalUrl: true });
    assert.equal(plan.action, "install");
  });

  it("does not install over a custom remote Ollama URL", () => {
    const plan = planOllamaBootstrap({ apiReachable: false, installed: false, isLocalUrl: false });
    assert.equal(plan.action, "blocked-remote");
  });

  it("picks official release assets for each OS", () => {
    assert.equal(pickReleaseAsset("macos", "arm64").fileName, "Ollama-darwin.zip");
    assert.equal(pickReleaseAsset("windows", "x64").fileName, "OllamaSetup.exe");
    assert.equal(pickReleaseAsset("windows", "arm64").fileName, "ollama-windows-arm64.zip");
    assert.equal(pickReleaseAsset("linux", "x64").fileName, "ollama-linux-amd64.tar.zst");
    assert.equal(pickReleaseAsset("linux", "arm64").fileName, "ollama-linux-arm64.tar.zst");
  });

  it("only allows official HTTPS Ollama download hosts", () => {
    assert.equal(isAllowedOllamaDownloadUrl(releaseAssetUrl("Ollama-darwin.zip")), true);
    assert.equal(isAllowedOllamaDownloadUrl(releaseChecksumUrl()), true);
    assert.equal(
      isAllowedOllamaDownloadUrl("https://objects.githubusercontent.com/github-production-release-asset/ollama"),
      true
    );
    assert.equal(isAllowedOllamaDownloadUrl("http://github.com/ollama/ollama/releases/latest/download/Ollama-darwin.zip"), false);
    assert.equal(isAllowedOllamaDownloadUrl("https://evil.example/Ollama-darwin.zip"), false);
  });

  it("parses the official sha256sum file", () => {
    const parsed = parseSha256SumFile(
      "307d687c55c9272cf3e67ed1cd5b66c8f567c10524e88bbcedccb5bd0fe0e2d6 ./Ollama-darwin.zip\n" +
        "c9863bd8abebee1edc956b10513ee80e553e8a9e23c23b3b2ba342e9d4ffcd66  OllamaSetup.exe\n"
    );
    assert.equal(parsed.get("Ollama-darwin.zip"), "307d687c55c9272cf3e67ed1cd5b66c8f567c10524e88bbcedccb5bd0fe0e2d6");
    assert.equal(parsed.get("OllamaSetup.exe"), "c9863bd8abebee1edc956b10513ee80e553e8a9e23c23b3b2ba342e9d4ffcd66");
  });

  it("lists OS-specific install locations and a user-facing confirm message", () => {
    assert.ok(ollamaBinaryCandidates("macos", "/Users/demo").some((p) => p.includes("Ollama.app")));
    assert.ok(ollamaAppCandidates("macos", "/Users/demo").includes("/Applications/Ollama.app"));
    assert.ok(ollamaBinaryCandidates("windows", "C:\\Users\\demo", { LOCALAPPDATA: "C:\\Users\\demo\\AppData\\Local" }).some((p) => p.includes("ollama.exe")));
    assert.ok(ollamaBinaryCandidates("linux", "/home/demo", {}, ["/tmp/runtime"]).some((p) => p.includes("/tmp/runtime")));
    assert.ok(installConfirmMessage("macos", "arm64").includes("SHA-256"));
    assert.equal(linuxExtractCommands("/tmp/a.tar.zst", "/tmp/out")[0]?.[1], "--zstd");
  });
});
