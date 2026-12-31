import { escapeHtml } from "./html-escape";

const MAX_MARKDOWN_CHARS = 200_000;

function renderInline(escapedText: string): string {
  let out = "";
  let i = 0;
  while (i < escapedText.length) {
    const ch = escapedText[i];
    if (ch === "`") {
      const end = escapedText.indexOf("`", i + 1);
      if (end > i + 1) {
        out += `<code class="inline-code">${escapedText.slice(i + 1, end)}</code>`;
        i = end + 1;
        continue;
      }
    }
    if (ch === "*" && escapedText[i + 1] === "*") {
      const end = escapedText.indexOf("**", i + 2);
      if (end > i + 2) {
        out += `<strong>${escapedText.slice(i + 2, end)}</strong>`;
        i = end + 2;
        continue;
      }
    }
    if (ch === "*") {
      const end = escapedText.indexOf("*", i + 1);
      if (end > i + 1 && escapedText[end - 1] !== "\n" && !escapedText.slice(i + 1, end).includes("\n")) {
        out += `<em>${escapedText.slice(i + 1, end)}</em>`;
        i = end + 1;
        continue;
      }
    }
    out += ch;
    i++;
  }
  return out;
}

function renderPlainFallback(markdown: string): string {
  return `<pre class="assistant-fallback">${escapeHtml(markdown)}</pre>`;
}

function renderMarkdownUnsafe(markdown: string): string {
  const normalized = String(markdown ?? "").replace(/\r\n/g, "\n");
  if (!normalized.trim()) {
    return "";
  }

  const clipped =
    normalized.length > MAX_MARKDOWN_CHARS
      ? `${normalized.slice(0, MAX_MARKDOWN_CHARS)}\n\n[Reply truncated for display.]`
      : normalized;

  const parts: Array<{ type: "text" | "code"; lang?: string; content: string }> = [];
  const fenceRe = /```([a-zA-Z0-9_+.-]*)\n([\s\S]*?)```/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = fenceRe.exec(clipped)) !== null) {
    if (match.index > lastIdx) {
      parts.push({ type: "text", content: clipped.slice(lastIdx, match.index) });
    }
    parts.push({
      type: "code",
      lang: match[1] || "",
      content: match[2].replace(/\n$/, ""),
    });
    lastIdx = fenceRe.lastIndex;
    if (match[0].length === 0) {
      fenceRe.lastIndex++;
    }
  }

  if (lastIdx < clipped.length) {
    const rest = clipped.slice(lastIdx);
    const openFence = rest.match(/^```([a-zA-Z0-9_+.-]*)\n([\s\S]*)$/);
    if (openFence) {
      parts.push({
        type: "code",
        lang: openFence[1] || "",
        content: openFence[2].replace(/\n$/, ""),
      });
    } else {
      parts.push({ type: "text", content: rest });
    }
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

export function renderSafeMarkdown(markdown: string): string {
  try {
    return renderMarkdownUnsafe(markdown);
  } catch {
    return renderPlainFallback(String(markdown ?? ""));
  }
}
