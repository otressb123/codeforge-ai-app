import { useState, useRef, useEffect, useCallback } from "react";
import type { FileNode } from "@/components/FileExplorer";
import { normalizePath, findNode, listFiles, writeFile, makeDir, removePath } from "@/lib/vfs";

interface TerminalPanelProps {
  files: FileNode[];
  onFilesChange: (mutator: (f: FileNode[]) => FileNode[]) => void;
}

type Line = { text: string; kind?: "cmd" | "err" | "info" };

const PYODIDE_VERSION = "0.26.4";
const loadPython = async (): Promise<any> => {
  const w = window as any;
  if (w.__pyodide) return w.__pyodide;
  if (!w.loadPyodide) {
    await new Promise<void>((res, rej) => {
      const s = document.createElement("script");
      s.src = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/pyodide.js`;
      s.onload = () => res(); s.onerror = () => rej(new Error("Could not download Python (needs internet the first time)"));
      document.head.appendChild(s);
    });
  }
  w.__pyodide = await w.loadPyodide({ indexURL: `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/` });
  return w.__pyodide;
};

const HELP = `Commands work on your real project files:
  ls [dir]          list files        cd <dir>        change folder
  pwd               current folder    cat <file>      show a file
  touch <file>      create empty file mkdir <dir>     create folder
  rm [-r] <path>    delete            mv <from> <to>  move / rename
  echo text > file  write a file      echo text >> f  append
  find [text]       list matching paths
  tree              show folder tree
  js <code>         run JavaScript    node <file.js>  run a JS file
  python <file.py>  run Python        py <code>       run Python code
  history  clear  help`;

const TerminalPanel = ({ files, onFilesChange }: TerminalPanelProps) => {
  const [lines, setLines] = useState<Line[]>([{ text: "CodeForge Terminal — type 'help'", kind: "info" }]);
  const [input, setInput] = useState("");
  const [cwd, setCwd] = useState("/");
  const [history, setHistory] = useState<string[]>([]);
  const [histIdx, setHistIdx] = useState(-1);
  const [busy, setBusy] = useState(false);
  const [pendingRm, setPendingRm] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const termRef = useRef<HTMLDivElement>(null);
  const filesRef = useRef(files);
  filesRef.current = files;

  useEffect(() => { termRef.current?.scrollTo({ top: termRef.current.scrollHeight }); }, [lines]);

  const out = useCallback((text: string, kind?: Line["kind"]) => setLines((p) => [...p, ...text.split("\n").map((t) => ({ text: t, kind }))]), []);
  const mutate = (fn: (f: FileNode[]) => FileNode[]) => { const next = fn(filesRef.current); filesRef.current = next; onFilesChange(() => next); };

  const runJs = (code: string) => {
    const logs: string[] = [];
    const fmt = (v: any) => { try { return typeof v === "string" ? v : JSON.stringify(v, null, 2) ?? String(v); } catch { return String(v); } };
    const con = { log: (...a: any[]) => logs.push(a.map(fmt).join(" ")), error: (...a: any[]) => logs.push(a.map(fmt).join(" ")), warn: (...a: any[]) => logs.push(a.map(fmt).join(" ")) };
    let result: any;
    try { result = new Function("console", `return (${code})`)(con); }
    catch (e) { if (!(e instanceof SyntaxError)) throw e; result = new Function("console", code)(con); }
    logs.forEach((l) => out(l));
    if (result !== undefined) out(fmt(result));
  };

  const runPy = async (code: string) => {
    out("[python] starting…", "info");
    const py = await loadPython();
    py.setStdout({ batched: (s: string) => out(s) });
    py.setStderr({ batched: (s: string) => out(s, "err") });
    const r = await py.runPythonAsync(code);
    if (r !== undefined && r !== null) out(String(r));
  };

  const readFile = (arg: string) => {
    const p = normalizePath(cwd, arg); const n = findNode(filesRef.current, p);
    if (!n) throw new Error(`${arg}: no such file`);
    if (n.type !== "file") throw new Error(`${arg}: is a directory`);
    return n.content || "";
  };

  const exec = async (raw: string) => {
    const redirect = raw.match(/^echo\s+(.*?)\s*(>>?)\s*(\S+)$/);
    if (redirect) {
      const [, text, op, target] = redirect;
      const p = normalizePath(cwd, target);
      const body = text.replace(/^["']|["']$/g, "") + "\n";
      const prev = op === ">>" ? (findNode(filesRef.current, p)?.content || "") : "";
      mutate((f) => writeFile(f, p, prev + body));
      return;
    }
    const [cmd, ...args] = raw.split(/\s+/);
    const rest = raw.slice(cmd.length).trim();
    switch (cmd) {
      case "help": out(HELP); break;
      case "clear": setLines([]); break;
      case "pwd": out(cwd); break;
      case "history": history.forEach((h, i) => out(`${i + 1}  ${h}`)); break;
      case "ls": {
        const p = normalizePath(cwd, args[0] || "."); const n = findNode(filesRef.current, p);
        if (!n) throw new Error(`${args[0]}: no such directory`);
        if (n.type === "file") { out(n.name); break; }
        out((n.children || []).map((c) => c.type === "folder" ? c.name + "/" : c.name).sort().join("  ") || "(empty)");
        break;
      }
      case "cd": {
        const p = normalizePath(cwd, args[0] || "/"); const n = findNode(filesRef.current, p);
        if (!n || n.type !== "folder") throw new Error(`${args[0]}: no such directory`);
        setCwd(p); break;
      }
      case "cat": if (!args[0]) throw new Error("usage: cat <file>"); out(readFile(args[0])); break;
      case "touch": {
        if (!args[0]) throw new Error("usage: touch <file>");
        const p = normalizePath(cwd, args[0]);
        if (!findNode(filesRef.current, p)) mutate((f) => writeFile(f, p, ""));
        break;
      }
      case "mkdir": { const a = args.filter((x) => x !== "-p"); if (!a[0]) throw new Error("usage: mkdir <dir>"); mutate((f) => makeDir(f, normalizePath(cwd, a[0]))); break; }
      case "rm": {
        const recursive = args.includes("-r") || args.includes("-rf");
        const target = args.find((a) => !a.startsWith("-"));
        if (!target) throw new Error("usage: rm [-r] <path>");
        const p = normalizePath(cwd, target); const n = findNode(filesRef.current, p);
        if (!n) throw new Error(`${target}: no such file or directory`);
        if (n.type === "folder") {
          if (!recursive) throw new Error(`${target}: is a directory (use rm -r)`);
          const count = listFiles(n.children || []).length;
          setPendingRm(p); out(`Delete ${p} and ${count} file(s) inside? type y to confirm`, "info"); break;
        }
        mutate((f) => removePath(f, p)); break;
      }
      case "mv": {
        if (args.length < 2) throw new Error("usage: mv <from> <to>");
        const from = normalizePath(cwd, args[0]); const n = findNode(filesRef.current, from);
        if (!n) throw new Error(`${args[0]}: no such file`);
        if (n.type !== "file") throw new Error("mv supports files only");
        let to = normalizePath(cwd, args[1]);
        if (findNode(filesRef.current, to)?.type === "folder") to = `${to === "/" ? "" : to}/${n.name}`;
        const content = n.content || "";
        mutate((f) => writeFile(removePath(f, from), to, content)); break;
      }
      case "find": {
        const q = (args[0] || "").toLowerCase();
        const base = cwd === "/" ? "" : cwd;
        const all = listFiles(filesRef.current).map((x) => x.path).filter((p) => p.startsWith(base + "/") && p.toLowerCase().includes(q));
        out(all.join("\n") || "(no matches)"); break;
      }
      case "tree": {
        const walk = (nodes: FileNode[], pre: string): string[] => nodes.flatMap((n, i) => {
          const last = i === nodes.length - 1;
          return [`${pre}${last ? "└── " : "├── "}${n.name}`, ...(n.children ? walk(n.children, pre + (last ? "    " : "│   ")) : [])];
        });
        const n = findNode(filesRef.current, cwd);
        out([cwd, ...walk(n?.children || [], "")].join("\n")); break;
      }
      case "js": if (!rest) throw new Error("usage: js <code>"); runJs(rest); break;
      case "node": if (!args[0]) throw new Error("usage: node <file.js>"); runJs(readFile(args[0])); break;
      case "python": case "python3": if (!args[0]) throw new Error("usage: python <file.py>"); await runPy(readFile(args[0])); break;
      case "py": if (!rest) throw new Error("usage: py <code>"); await runPy(rest); break;
      default: throw new Error(`command not found: ${cmd} (type 'help')`);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = input.trim();
    setInput(""); setHistIdx(-1);
    if (pendingRm) {
      const p = pendingRm; setPendingRm(null);
      out(`> ${raw}`, "cmd");
      if (raw.toLowerCase() === "y") { mutate((f) => removePath(f, p)); out(`removed ${p}`, "info"); }
      else out("cancelled", "info");
      return;
    }
    if (!raw) return;
    out(`${cwd} $ ${raw}`, "cmd");
    setHistory((h) => [...h, raw]);
    setBusy(true);
    try { await exec(raw); } catch (err: any) { out(err?.message || String(err), "err"); }
    finally { setBusy(false); setTimeout(() => inputRef.current?.focus(), 0); }
  };

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowUp" && history.length) {
      e.preventDefault(); const i = histIdx < 0 ? history.length - 1 : Math.max(0, histIdx - 1);
      setHistIdx(i); setInput(history[i]);
    } else if (e.key === "ArrowDown" && histIdx >= 0) {
      e.preventDefault(); const i = histIdx + 1;
      if (i >= history.length) { setHistIdx(-1); setInput(""); } else { setHistIdx(i); setInput(history[i]); }
    } else if (e.key === "Tab") {
      e.preventDefault();
      const parts = input.split(" "); const last = parts[parts.length - 1];
      const dirPart = last.includes("/") ? last.slice(0, last.lastIndexOf("/") + 1) : "";
      const dir = findNode(filesRef.current, normalizePath(cwd, dirPart || "."));
      const opts = (dir?.children || []).filter((c) => c.name.startsWith(last.slice(dirPart.length)));
      if (opts.length === 1) { parts[parts.length - 1] = dirPart + opts[0].name + (opts[0].type === "folder" ? "/" : ""); setInput(parts.join(" ")); }
      else if (opts.length > 1) out(opts.map((o) => o.name).join("  "), "info");
    } else if (e.key === "l" && e.ctrlKey) { e.preventDefault(); setLines([]); }
  };

  return (
    <div className="h-full bg-sidebar flex flex-col font-mono text-sm">
      <div className="p-3 border-b border-border flex items-center gap-2">
        <div className="flex gap-1.5">
          <div className="w-3 h-3 rounded-full bg-destructive" />
          <div className="w-3 h-3 rounded-full bg-warning" />
          <div className="w-3 h-3 rounded-full bg-success" />
        </div>
        <span className="text-xs text-muted-foreground">Terminal · {cwd}</span>
      </div>
      <div ref={termRef} className="flex-1 overflow-y-auto p-3 scrollbar-thin" onClick={() => inputRef.current?.focus()}>
        {lines.map((l, i) => (
          <div key={i} className={`whitespace-pre-wrap break-words ${l.kind === "cmd" ? "text-success" : l.kind === "err" ? "text-destructive" : l.kind === "info" ? "text-muted-foreground" : "text-foreground/80"}`}>
            {l.text || "\u00A0"}
          </div>
        ))}
        <form onSubmit={submit} className="flex items-center gap-2">
          <span className="text-success">{pendingRm ? "confirm?" : `${cwd} $`}</span>
          <input ref={inputRef} aria-label="Terminal input" type="text" value={input} disabled={busy}
            onChange={(e) => setInput(e.target.value)} onKeyDown={onKey}
            className="flex-1 bg-transparent outline-none text-foreground caret-primary" autoComplete="off" spellCheck={false} />
        </form>
      </div>
    </div>
  );
};

export default TerminalPanel;
