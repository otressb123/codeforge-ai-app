import type { FileNode } from "@/components/FileExplorer";

/** Real operations on the CodeForge project file tree. Paths look like "/src/App.tsx". */

export const normalizePath = (cwd: string, target = "."): string => {
  const raw = target.startsWith("/") ? target : `${cwd.replace(/\/$/, "")}/${target}`;
  const out: string[] = [];
  for (const part of raw.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") out.pop();
    else out.push(part);
  }
  return "/" + out.join("/");
};

export const findNode = (files: FileNode[], path: string): FileNode | null => {
  if (path === "/") return { name: "", type: "folder", children: files };
  const parts = path.split("/").filter(Boolean);
  let level: FileNode[] | undefined = files;
  let node: FileNode | null = null;
  for (const p of parts) {
    node = level?.find((n) => n.name === p) ?? null;
    if (!node) return null;
    level = node.children;
  }
  return node;
};

export const listFiles = (files: FileNode[], base = ""): { path: string; content: string }[] => {
  const out: { path: string; content: string }[] = [];
  for (const n of files) {
    const p = `${base}/${n.name}`;
    if (n.type === "file") out.push({ path: p, content: n.content || "" });
    if (n.children) out.push(...listFiles(n.children, p));
  }
  return out;
};

const clone = (files: FileNode[]): FileNode[] =>
  files.map((n) => ({ ...n, children: n.children ? clone(n.children) : undefined }));

/** Create or overwrite a file, creating parent folders. */
export const writeFile = (files: FileNode[], path: string, content: string): FileNode[] => {
  const next = clone(files);
  const parts = path.split("/").filter(Boolean);
  let level = next;
  for (let i = 0; i < parts.length - 1; i++) {
    let dir = level.find((n) => n.name === parts[i]);
    if (!dir) { dir = { name: parts[i], type: "folder", children: [] }; level.push(dir); }
    if (dir.type !== "folder") throw new Error(`${parts.slice(0, i + 1).join("/")}: not a directory`);
    dir.children = dir.children || [];
    level = dir.children;
  }
  const name = parts[parts.length - 1];
  if (!name) throw new Error("missing file name");
  const existing = level.find((n) => n.name === name);
  if (existing?.type === "folder") throw new Error(`${path}: is a directory`);
  if (existing) existing.content = content;
  else level.push({ name, type: "file", content });
  return next;
};

export const makeDir = (files: FileNode[], path: string): FileNode[] => {
  const next = clone(files);
  let level = next;
  for (const p of path.split("/").filter(Boolean)) {
    let dir = level.find((n) => n.name === p);
    if (!dir) { dir = { name: p, type: "folder", children: [] }; level.push(dir); }
    if (dir.type !== "folder") throw new Error(`${p}: not a directory`);
    dir.children = dir.children || [];
    level = dir.children;
  }
  return next;
};

export const removePath = (files: FileNode[], path: string): FileNode[] => {
  const parts = path.split("/").filter(Boolean);
  if (!parts.length) throw new Error("refusing to remove /");
  const next = clone(files);
  const parent = parts.length === 1 ? { children: next } as FileNode : findNode(next, "/" + parts.slice(0, -1).join("/"));
  const list = parent?.children;
  const idx = list ? list.findIndex((n) => n.name === parts[parts.length - 1]) : -1;
  if (!list || idx < 0) throw new Error(`${path}: no such file or directory`);
  list.splice(idx, 1);
  return next;
};

export interface SearchOptions { caseSensitive?: boolean; wholeWord?: boolean; regex?: boolean; maxResults?: number }
export interface SearchHit { path: string; line: number; column: number; text: string; matchLength: number }

const BINARY_EXT = /\.(png|jpe?g|gif|webp|ico|bmp|mp3|wav|ogg|mp4|webm|glb|gltf|woff2?|ttf|zip|pdf)$/i;
const MAX_FILE_CHARS = 1_000_000;

export const buildMatcher = (query: string, opts: SearchOptions = {}): RegExp => {
  let src = opts.regex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (opts.wholeWord) src = `\\b${src}\\b`;
  return new RegExp(src, opts.caseSensitive ? "g" : "gi");
};

export const searchFiles = (files: FileNode[], query: string, opts: SearchOptions = {}): SearchHit[] => {
  if (!query) return [];
  const re = buildMatcher(query, opts);
  const max = opts.maxResults ?? 500;
  const hits: SearchHit[] = [];
  for (const f of listFiles(files)) {
    if (BINARY_EXT.test(f.path) || f.content.length > MAX_FILE_CHARS || f.content.startsWith("data:")) continue;
    const lines = f.content.split("\n");
    for (let i = 0; i < lines.length; i++) {
      re.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = re.exec(lines[i]))) {
        if (m[0].length === 0) { re.lastIndex++; continue; }
        hits.push({ path: f.path, line: i + 1, column: m.index + 1, text: lines[i], matchLength: m[0].length });
        if (hits.length >= max) return hits;
      }
    }
  }
  return hits;
};
