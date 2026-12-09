/** Pure Git blob comparison; remote transport remains disabled until per-user access is configured. */

export interface RemoteFile { path: string; sha: string; size: number }
export interface FileChange { path: string; status: "added" | "modified" | "deleted" }

/** The SHA git itself assigns to a file's content, so local and remote files can be compared exactly. */
export const gitBlobSha = async (content: string) => {
  const body = new TextEncoder().encode(content);
  const header = new TextEncoder().encode(`blob ${body.length}\0`);
  const all = new Uint8Array(header.length + body.length);
  all.set(header); all.set(body, header.length);
  const hash = await crypto.subtle.digest("SHA-1", all);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
};

export const diffFiles = async (local: { path: string; content: string }[], remote: RemoteFile[]): Promise<FileChange[]> => {
  const rmap = new Map(remote.map((r) => [r.path, r.sha]));
  const changes: FileChange[] = [];
  for (const f of local) {
    const sha = rmap.get(f.path);
    if (!sha) changes.push({ path: f.path, status: "added" });
    else if (sha !== (await gitBlobSha(f.content))) changes.push({ path: f.path, status: "modified" });
    rmap.delete(f.path);
  }
  for (const p of rmap.keys()) changes.push({ path: p, status: "deleted" });
  return changes.sort((a, b) => a.path.localeCompare(b.path));
};

