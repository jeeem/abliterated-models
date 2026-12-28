import { escapeHtml } from "./html-escape";

function renderInline(escapedText: string): string {
  // Inline code first so formatting markers inside code are untouched.
  const codeSpans: string[] = [];
  let text = escapedText.replace(/`([^`]+)`/g, (_match, code: string) => {
    const token = `\u0000CODE${codeSpans.length}\u0000`;
    codeSpans.push(`<code class="inline-code">${code}</code>`);
    return token;
  });

  text = text.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  text = text.replace(/\*([^*\n]+)\*/g, "<em>$1</em>");

  for (let i = 0; i < codeSpans.length; i++) {
    text = text.replace(`\u0000CODE${i}\u0000`, codeSpans[i]);
  }
  return text;
}

export function renderSafeMarkdown(markdown: string): string {
  const normalized = String(markdown ?? "").replace(/\r\n/g, "\n");
  if (!normalized.trim()) {
    return "";
  }

  // Split by fenced code blocks while preserving them.
  const parts: Array<{ type: "text" | "code"; lang?: string; content: string }> = [];
  const fenceRe = /```([a-zA-Z0-9_+.-]*)\n([\s\S]*?)```/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = fenceRe.exec(normalized)) !== null) {
    if (match.index > lastIdx) {
      parts.push({ type: "text", content: normalized.slice(lastIdx, match.index) });
    }
    parts.push({
      type: "code",
      lang: match[1] || "",
      content: match[2].replace(/\n$/, ""),
    });
    lastIdx = fenceRe.lastIndex;
  }

  if (lastIdx < normalized.length) {
    parts.push({ type: "text", content: normalized.slice(lastIdx) });
  }

  const htmlBlocks: string[] = [];

  for (const part of parts) {
    if (part.type === "code") {
      const langLabel = part.lang ? escapeHtml(part.lang) : "code";
      const safeCode = escapeHtml(part.content);
      htmlBlocks.push(
        `<div class="code-block">` +
          `<div class="code-header">` +
            `<span class="code-lang">${langLabel}</span>` +
            `<button class="copy-code-btn" type="button" aria-label="Copy code">Copy</button>` +
          `</div>` +
          `<pre><code>${safeCode}</code></pre>` +
        `</div>`
      );
      continue;
    }

    const lines = part.content.split("\n");
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) {
        i++;
        continue;
      }

      const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
      if (headingMatch) {
        const level = Math.min(4, headingMatch[1].length + 2);
        htmlBlocks.push(`<h${level}>${renderInline(escapeHtml(headingMatch[2].trim()))}</h${level}>`);
        i++;
        continue;
      }

      if (/^\s*[-*]\s+/.test(line)) {
        const items: string[] = [];
        while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
          const itemText = lines[i].replace(/^\s*[-*]\s+/, "");
          items.push(`<li>${renderInline(escapeHtml(itemText))}</li>`);
          i++;
        }
        htmlBlocks.push(`<ul>${items.join("")}</ul>`);
        continue;
      }

      if (/^\s*\d+\.\s+/.test(line)) {
        const items: string[] = [];
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
          const itemText = lines[i].replace(/^\s*\d+\.\s+/, "");
          items.push(`<li>${renderInline(escapeHtml(itemText))}</li>`);
          i++;
        }
        htmlBlocks.push(`<ol>${items.join("")}</ol>`);
        continue;
      }

      const paraLines: string[] = [];
      while (
        i < lines.length &&
        lines[i].trim() !== "" &&
        !/^(#{1,3})\s+/.test(lines[i]) &&
        !/^\s*[-*]\s+/.test(lines[i]) &&
        !/^\s*\d+\.\s+/.test(lines[i])
      ) {
        paraLines.push(renderInline(escapeHtml(lines[i])));
        i++;
      }
      htmlBlocks.push(`<p>${paraLines.join("<br>")}</p>`);
    }
  }

  return htmlBlocks.join("");
}
