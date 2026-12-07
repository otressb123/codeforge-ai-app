import { describe, it, expect } from "vitest";
import { searchFiles, writeFile, removePath, makeDir, findNode, normalizePath } from "@/lib/vfs";
import type { FileNode } from "@/components/FileExplorer";

const tree: FileNode[] = [
  { name: "src", type: "folder", children: [
    { name: "App.tsx", type: "file", content: "const App = () => {\n  return <Button />;\n};" },
    { name: "logo.png", type: "file", content: "Button" },
  ] },
];

describe("vfs", () => {
  it("searches real file contents with exact line and column", () => {
    const hits = searchFiles(tree, "button");
    expect(hits).toEqual([{ path: "/src/App.tsx", line: 2, column: 11, text: "  return <Button />;", matchLength: 6 }]);
  });
  it("respects case sensitivity and whole word", () => {
    expect(searchFiles(tree, "button", { caseSensitive: true })).toHaveLength(0);
    expect(searchFiles(tree, "Butt", { wholeWord: true })).toHaveLength(0);
  });
  it("writes, creates folders and removes", () => {
    let t = writeFile(tree, "/lib/a.py", "print(1)");
    expect(findNode(t, "/lib/a.py")?.content).toBe("print(1)");
    t = makeDir(t, "/x/y");
    expect(findNode(t, "/x/y")?.type).toBe("folder");
    t = removePath(t, "/lib");
    expect(findNode(t, "/lib")).toBeNull();
    expect(findNode(tree, "/lib")).toBeNull();
  });
  it("normalizes paths", () => {
    expect(normalizePath("/src", "../lib/./a")).toBe("/lib/a");
  });
});
