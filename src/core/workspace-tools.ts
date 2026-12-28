import * as fs from "node:fs";
import * as path from "node:path";

export interface WorkspaceToolDefinition {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: {
      type: "object";
      properties: Record<string, { type: string; description: string }>;
      required: string[];
    };
  };
}

export interface WorkspaceFileWriter {
  writeFile(absPath: string, content: string, isEdit: boolean): Promise<void>;
}

export interface WorkspaceToolResult {
  ok: boolean;
  summary: string;
  output: string;
  touchedFile?: string;
}

export interface SafePathResult {
  absPath: string;
  relPath: string;
}

const SKIPPED_DIRS = new Set([
  ".git",
  "node_modules",
  "out",
  "dist",
  ".next",
  ".cache",
  "build",
  "coverage",
  "target",
  ".vscode-test",
  "__pycache__",
  ".venv",
]);

const MAX_LIST_ENTRIES = 250;
const MAX_SEARCH_MATCHES = 50;
const MAX_SEARCH_FILES = 1500;
const MAX_SEARCH_FILE_BYTES = 1024 * 1024;
const MAX_READ_LINES = 400;
const MAX_READ_CHARS = 24000;

function toPosix(p: string): string {
  return p.split(path.sep).join("/");
}

function getRealRoot(workspaceRoot: string): string {
  const resolved = path.resolve(workspaceRoot);
  try {
    return fs.realpathSync(resolved);
  } catch {
    return resolved;
  }
}

function isInsideRoot(rootDir: string, candidate: string): boolean {
  const rel = path.relative(rootDir, candidate);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

export function resolveSafeWorkspacePath(
  workspaceRoot: string,
  inputPath?: string
): SafePathResult {
  if (!workspaceRoot || typeof workspaceRoot !== "string") {
    throw new Error("No workspace folder is open.");
  }
  const raw = (inputPath ?? ".").trim();
  if (raw.includes("\0")) {
    throw new Error("Invalid path: null byte not allowed.");
  }

  const realRoot = getRealRoot(workspaceRoot);
  const resolved = path.isAbsolute(raw)
    ? path.resolve(raw)
    : path.resolve(realRoot, raw || ".");

  if (!isInsideRoot(realRoot, resolved)) {
    throw new Error(`Path escapes workspace root: ${raw}`);
  }

  // Verify existing path or nearest existing ancestor against symlink escapes.
  let probe = resolved;
  while (!fs.existsSync(probe)) {
    const parent = path.dirname(probe);
    if (parent === probe) break;
    probe = parent;
  }
  if (fs.existsSync(probe)) {
    const realProbe = fs.realpathSync(probe);
    if (!isInsideRoot(realRoot, realProbe)) {
      throw new Error(`Symlink target escapes workspace root: ${raw}`);
    }
  }

  const rel = toPosix(path.relative(realRoot, resolved)) || ".";
  return { absPath: resolved, relPath: rel };
}

function looksBinary(buf: Buffer): boolean {
  const len = Math.min(buf.length, 8192);
  for (let i = 0; i < len; i++) {
    if (buf[i] === 0) return true;
  }
  return false;
}

export function getWorkspaceToolDefinitions(options: {
  allowEdits: boolean;
}): WorkspaceToolDefinition[] {
  const readTools: WorkspaceToolDefinition[] = [
    {
      type: "function",
      function: {
        name: "list_files",
        description:
          "List files and folders inside the workspace. Skips .git, node_modules, out, and dist.",
        parameters: {
          type: "object",
          properties: {
            dir: {
              type: "string",
              description: "Relative directory path inside the workspace (default: '.').",
            },
            maxDepth: {
              type: "number",
              description: "Maximum folder depth to traverse from 1 to 8 (default: 4).",
            },
          },
          required: [],
        },
      },
    },
    {
      type: "function",
      function: {
        name: "search_files",
        description:
          "Search for a text string across workspace source files and return file:line: snippet matches.",
        parameters: {
          type: "object",
          properties: {
            query: {
              type: "string",
              description: "Case-insensitive text to search for.",
            },
            dir: {
              type: "string",
              description: "Optional relative subdirectory to narrow the search (default: '.').",
            },
          },
          required: ["query"],
        },
      },
    },
    {
      type: "function",
      function: {
        name: "read_file",
        description:
          "Read a text file in the workspace with 1-based line numbers.",
        parameters: {
          type: "object",
          properties: {
            path: {
              type: "string",
              description: "Relative file path inside the workspace.",
            },
            startLine: {
              type: "number",
              description: "Optional 1-based starting line number (default: 1).",
            },
            endLine: {
              type: "number",
              description: "Optional 1-based ending line number (default: startLine + 249).",
            },
          },
          required: ["path"],
        },
      },
    },
  ];

  if (!options.allowEdits) {
    return readTools;
  }

  return [
    ...readTools,
    {
      type: "function",
      function: {
        name: "edit_file",
        description:
          "Replace an exact unique snippet in an existing workspace file. Read the file first so oldText matches verbatim.",
        parameters: {
          type: "object",
          properties: {
            path: {
              type: "string",
              description: "Relative path to the existing file inside the workspace.",
            },
            oldText: {
              type: "string",
              description: "Exact unique text currently in the file to replace.",
            },
            newText: {
              type: "string",
              description: "Replacement text.",
            },
          },
          required: ["path", "oldText", "newText"],
        },
      },
    },
    {
      type: "function",
      function: {
        name: "write_file",
        description:
          "Create a new file or overwrite an existing file inside the workspace.",
        parameters: {
          type: "object",
          properties: {
            path: {
              type: "string",
              description: "Relative file path inside the workspace.",
            },
            content: {
              type: "string",
              description: "Complete file content to write.",
            },
          },
          required: ["path", "content"],
        },
      },
    },
  ];
}

function parseArgs(rawArgs: Record<string, unknown> | string | undefined): Record<string, unknown> {
  if (!rawArgs) return {};
  if (typeof rawArgs === "string") {
    try {
      const parsed = JSON.parse(rawArgs);
      return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  return rawArgs;
}

const defaultWriter: WorkspaceFileWriter = {
  async writeFile(absPath: string, content: string): Promise<void> {
    fs.mkdirSync(path.dirname(absPath), { recursive: true });
    fs.writeFileSync(absPath, content, "utf8");
  },
};

function runListFiles(workspaceRoot: string, args: Record<string, unknown>): WorkspaceToolResult {
  const dirArg = typeof args.dir === "string" && args.dir.trim() ? args.dir.trim() : ".";
  const rawDepth = typeof args.maxDepth === "number" ? args.maxDepth : Number(args.maxDepth);
  const maxDepth = Number.isFinite(rawDepth) ? Math.max(1, Math.min(8, Math.floor(rawDepth))) : 4;

  const target = resolveSafeWorkspacePath(workspaceRoot, dirArg);
  if (!fs.existsSync(target.absPath)) {
    return { ok: false, summary: `List failed: ${target.relPath}`, output: `Directory not found: ${target.relPath}` };
  }
  const stat = fs.statSync(target.absPath);
  if (!stat.isDirectory()) {
    return { ok: false, summary: `List failed: ${target.relPath}`, output: `Not a directory: ${target.relPath}` };
  }

  const realRoot = getRealRoot(workspaceRoot);
  const entries: string[] = [];
  let truncated = false;

  const walk = (dirPath: string, depth: number) => {
    if (depth > maxDepth || truncated) return;
    let items: fs.Dirent[];
    try {
      items = fs.readdirSync(dirPath, { withFileTypes: true });
    } catch {
      return;
    }
    items.sort((a, b) => a.name.localeCompare(b.name));
    for (const item of items) {
      if (truncated) break;
      if (item.isDirectory() && SKIPPED_DIRS.has(item.name)) continue;
      const full = path.join(dirPath, item.name);
      const rel = toPosix(path.relative(realRoot, full));
      if (item.isDirectory()) {
        entries.push(`${rel}/`);
        if (entries.length >= MAX_LIST_ENTRIES) {
          truncated = true;
          break;
        }
        walk(full, depth + 1);
      } else if (item.isFile()) {
        entries.push(rel);
        if (entries.length >= MAX_LIST_ENTRIES) {
          truncated = true;
          break;
        }
      }
    }
  };

  walk(target.absPath, 1);

  const labelDir = target.relPath === "." ? "workspace" : target.relPath;
  const header = truncated
    ? `Showing first ${entries.length} entries in ${labelDir} (truncated):`
    : `Found ${entries.length} entries in ${labelDir}:`;
  const output = entries.length > 0 ? `${header}\n${entries.join("\n")}` : `No files found in ${labelDir}.`;
  return {
    ok: true,
    summary: `Listed ${labelDir} (${entries.length} items)`,
    output,
  };
}

function runSearchFiles(workspaceRoot: string, args: Record<string, unknown>): WorkspaceToolResult {
  const query = typeof args.query === "string" ? args.query.trim() : "";
  if (!query) {
    return { ok: false, summary: "Search failed", output: "Missing required parameter: query" };
  }
  const dirArg = typeof args.dir === "string" && args.dir.trim() ? args.dir.trim() : ".";
  const target = resolveSafeWorkspacePath(workspaceRoot, dirArg);
  if (!fs.existsSync(target.absPath) || !fs.statSync(target.absPath).isDirectory()) {
    return { ok: false, summary: `Search failed: ${target.relPath}`, output: `Directory not found: ${target.relPath}` };
  }

  const realRoot = getRealRoot(workspaceRoot);
  const needle = query.toLowerCase();
  const matches: string[] = [];
  let scannedFiles = 0;
  let truncated = false;

  const walk = (dirPath: string) => {
    if (truncated || scannedFiles >= MAX_SEARCH_FILES) return;
    let items: fs.Dirent[];
    try {
      items = fs.readdirSync(dirPath, { withFileTypes: true });
    } catch {
      return;
    }
    items.sort((a, b) => a.name.localeCompare(b.name));
    for (const item of items) {
      if (truncated || scannedFiles >= MAX_SEARCH_FILES) break;
      if (item.isDirectory()) {
        if (SKIPPED_DIRS.has(item.name)) continue;
        walk(path.join(dirPath, item.name));
      } else if (item.isFile()) {
        const full = path.join(dirPath, item.name);
        let st: fs.Stats;
        try {
          st = fs.statSync(full);
        } catch {
          continue;
        }
        if (st.size > MAX_SEARCH_FILE_BYTES) continue;
        scannedFiles++;
        let buf: Buffer;
        try {
          buf = fs.readFileSync(full);
        } catch {
          continue;
        }
        if (looksBinary(buf)) continue;
        const text = buf.toString("utf8");
        const lines = text.split(/\r?\n/);
        const rel = toPosix(path.relative(realRoot, full));
        for (let i = 0; i < lines.length; i++) {
          if (lines[i].toLowerCase().includes(needle)) {
            const snippet = lines[i].trim().slice(0, 180);
            matches.push(`${rel}:${i + 1}: ${snippet}`);
            if (matches.length >= MAX_SEARCH_MATCHES) {
              truncated = true;
              break;
            }
          }
        }
      }
    }
  };

  walk(target.absPath);

  const shortQuery = query.length > 32 ? query.slice(0, 29) + "..." : query;
  if (matches.length === 0) {
    return {
      ok: true,
      summary: `Searched "${shortQuery}" (0 matches)`,
      output: `No matches for "${query}" across ${scannedFiles} files.`,
    };
  }
  const footer = truncated ? `\n(Stopped at ${MAX_SEARCH_MATCHES} matches; narrow query or dir for more.)` : "";
  return {
    ok: true,
    summary: `Searched "${shortQuery}" (${matches.length} matches)`,
    output: matches.join("\n") + footer,
  };
}

function runReadFile(workspaceRoot: string, args: Record<string, unknown>): WorkspaceToolResult {
  const filePath = typeof args.path === "string" ? args.path.trim() : "";
  if (!filePath) {
    return { ok: false, summary: "Read failed", output: "Missing required parameter: path" };
  }
  const target = resolveSafeWorkspacePath(workspaceRoot, filePath);
  if (!fs.existsSync(target.absPath)) {
    return { ok: false, summary: `Read failed: ${target.relPath}`, output: `File not found: ${target.relPath}` };
  }
  const st = fs.statSync(target.absPath);
  if (!st.isFile()) {
    return { ok: false, summary: `Read failed: ${target.relPath}`, output: `Not a regular file: ${target.relPath}` };
  }
  const buf = fs.readFileSync(target.absPath);
  if (looksBinary(buf)) {
    return { ok: false, summary: `Binary file: ${target.relPath}`, output: `Cannot read binary file: ${target.relPath}` };
  }

  const allLines = buf.toString("utf8").split(/\r?\n/);
  const totalLines = allLines.length;
  const rawStart = typeof args.startLine === "number" ? args.startLine : Number(args.startLine);
  const startLine = Number.isFinite(rawStart) ? Math.max(1, Math.min(totalLines, Math.floor(rawStart))) : 1;
  const rawEnd = typeof args.endLine === "number" ? args.endLine : Number(args.endLine);
  const defaultEnd = Math.min(totalLines, startLine + 249);
  const requestedEnd = Number.isFinite(rawEnd) ? Math.max(startLine, Math.min(totalLines, Math.floor(rawEnd))) : defaultEnd;
  const clampedEnd = Math.min(requestedEnd, startLine + MAX_READ_LINES - 1);

  const numbered: string[] = [];
  let charCount = 0;
  let actualEnd = startLine - 1;
  let charTruncated = false;

  for (let lineNo = startLine; lineNo <= clampedEnd; lineNo++) {
    const entry = `${lineNo}: ${allLines[lineNo - 1]}`;
    if (charCount + entry.length + 1 > MAX_READ_CHARS && numbered.length > 0) {
      charTruncated = true;
      break;
    }
    numbered.push(entry);
    charCount += entry.length + 1;
    actualEnd = lineNo;
  }

  const hasMore = actualEnd < totalLines;
  const header = `File: ${target.relPath} (lines ${startLine}-${actualEnd} of ${totalLines})`;
  const footer = hasMore
    ? `\n(${charTruncated ? "Output size cap reached. " : ""}Call read_file with startLine=${actualEnd + 1} to read more.)`
    : "";

  return {
    ok: true,
    summary: `Read ${target.relPath} (lines ${startLine}-${actualEnd})`,
    output: `${header}\n${numbered.join("\n")}${footer}`,
  };
}

async function runEditFile(
  workspaceRoot: string,
  args: Record<string, unknown>,
  writer: WorkspaceFileWriter
): Promise<WorkspaceToolResult> {
  const filePath = typeof args.path === "string" ? args.path.trim() : "";
  const oldText = typeof args.oldText === "string" ? args.oldText : "";
  const newText = typeof args.newText === "string" ? args.newText : "";

  if (!filePath) {
    return { ok: false, summary: "Edit failed", output: "Missing required parameter: path" };
  }
  if (!oldText) {
    return { ok: false, summary: `Edit failed: ${filePath}`, output: "oldText must be a non-empty string." };
  }

  const target = resolveSafeWorkspacePath(workspaceRoot, filePath);
  if (!fs.existsSync(target.absPath) || !fs.statSync(target.absPath).isFile()) {
    return { ok: false, summary: `Edit failed: ${target.relPath}`, output: `File not found: ${target.relPath}` };
  }

  const existing = fs.readFileSync(target.absPath, "utf8");
  const firstIdx = existing.indexOf(oldText);
  if (firstIdx === -1) {
    return {
      ok: false,
      summary: `Edit failed: ${target.relPath}`,
      output: `Could not find exact oldText in ${target.relPath}. Read the file and pass verbatim text.`,
    };
  }
  const secondIdx = existing.indexOf(oldText, firstIdx + oldText.length);
  if (secondIdx !== -1) {
    return {
      ok: false,
      summary: `Edit failed: ${target.relPath}`,
      output: `oldText matched multiple locations in ${target.relPath}. Include more surrounding lines so the match is unique.`,
    };
  }

  const updated = existing.slice(0, firstIdx) + newText + existing.slice(firstIdx + oldText.length);
  await writer.writeFile(target.absPath, updated, true);

  const startLine = existing.slice(0, firstIdx).split(/\r?\n/).length;
  const oldLineCount = oldText.split(/\r?\n/).length;
  const newLineCount = newText.split(/\r?\n/).length;
  return {
    ok: true,
    summary: `Edited ${target.relPath}`,
    output: `Updated ${target.relPath} starting at line ${startLine} (${oldLineCount} lines replaced with ${newLineCount} lines).`,
    touchedFile: target.relPath,
  };
}

async function runWriteFile(
  workspaceRoot: string,
  args: Record<string, unknown>,
  writer: WorkspaceFileWriter
): Promise<WorkspaceToolResult> {
  const filePath = typeof args.path === "string" ? args.path.trim() : "";
  if (!filePath) {
    return { ok: false, summary: "Write failed", output: "Missing required parameter: path" };
  }
  if (typeof args.content !== "string") {
    return { ok: false, summary: `Write failed: ${filePath}`, output: "Missing required parameter: content" };
  }

  const target = resolveSafeWorkspacePath(workspaceRoot, filePath);
  const existed = fs.existsSync(target.absPath);
  await writer.writeFile(target.absPath, args.content, existed);

  const bytes = Buffer.byteLength(args.content, "utf8");
  const lines = args.content.split(/\r?\n/).length;
  return {
    ok: true,
    summary: `${existed ? "Updated" : "Created"} ${target.relPath}`,
    output: `${existed ? "Overwrote" : "Created"} ${target.relPath} (${lines} lines, ${bytes} bytes).`,
    touchedFile: target.relPath,
  };
}

export async function executeWorkspaceTool(
  workspaceRoot: string | null,
  name: string,
  rawArgs: Record<string, unknown> | string | undefined,
  options: { allowEdits: boolean; writer?: WorkspaceFileWriter }
): Promise<WorkspaceToolResult> {
  if (!workspaceRoot) {
    return {
      ok: false,
      summary: `${name} skipped (no folder open)`,
      output: "No workspace folder is open in VS Code. Open a project folder to use codebase tools.",
    };
  }

  const args = parseArgs(rawArgs);
  const writer = options.writer ?? defaultWriter;

  try {
    switch (name) {
      case "list_files":
        return runListFiles(workspaceRoot, args);
      case "search_files":
        return runSearchFiles(workspaceRoot, args);
      case "read_file":
        return runReadFile(workspaceRoot, args);
      case "edit_file":
        if (!options.allowEdits) {
          return {
            ok: false,
            summary: "Edit blocked (read-only mode)",
            output: "File edits are disabled. Enable 'Allow file edits' in the chat bar to modify files.",
          };
        }
        return await runEditFile(workspaceRoot, args, writer);
      case "write_file":
        if (!options.allowEdits) {
          return {
            ok: false,
            summary: "Write blocked (read-only mode)",
            output: "File edits are disabled. Enable 'Allow file edits' in the chat bar to write files.",
          };
        }
        return await runWriteFile(workspaceRoot, args, writer);
      default:
        return {
          ok: false,
          summary: `Unknown tool: ${name}`,
          output: `Unknown tool "${name}". Available tools: list_files, search_files, read_file, edit_file, write_file.`,
        };
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      summary: `${name} blocked`,
      output: msg,
    };
  }
}
