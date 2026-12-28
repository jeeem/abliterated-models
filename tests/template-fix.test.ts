import * as assert from "node:assert/strict";
import { describe, it } from "node:test";
import { analyzeAndPatchTemplate } from "../src/core/template-fix";

describe("analyzeAndPatchTemplate", () => {
  it("detects and patches the real Qwen3.5 late system message guard", () => {
    const qwenTemplate = `{%- for message in messages %}
    {%- set content = render_content(message.content, true)|trim %}
    {%- if message.role == "system" %}
        {%- if not loop.first %}
            {{- raise_exception('System message must be at the beginning.') }}
        {%- endif %}
    {%- elif message.role == "user" %}
        {{- '<|im_start|>' + message.role + '\n' + content + '<|im_end|>\n' }}
    {%- endif %}
{%- endfor %}`;

    const res = analyzeAndPatchTemplate(qwenTemplate);
    assert.equal(res.hasLateSystemBug, true);
    assert.equal(res.patched, true);
    assert.equal(res.patchedTemplate.includes("raise_exception"), false);
    assert.equal(res.patchedTemplate.includes("<|im_start|>system"), true);
  });

  it("leaves already-safe templates untouched", () => {
    const safeTemplate = "{{- '<|im_start|>' + message.role + '\n' + message.content + '<|im_end|>\n' }}";
    const res = analyzeAndPatchTemplate(safeTemplate);
    assert.equal(res.hasLateSystemBug, false);
    assert.equal(res.patched, false);
    assert.equal(res.patchedTemplate, safeTemplate);
  });
});
