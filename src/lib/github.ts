/** Real GitHub sync through the GitHub REST API, using the user's own personal access token. */

const API = "https://api.github.com";

export interface GitHubConfig { token: string; owner: string; repo: string; branch: string }
export interface RemoteFile { path: string; sha: string; size: number }
export interface FileChange { path: string; status: "added" | "modified" | "deleted" }

export const gh = async (token: string, path: string, init: RequestInit = {}) => {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers || {}) },
  });
  if (!res.ok) {
    let msg = `${res.status}`;
    try { const j = await res.json(); msg = j.message || msg; } catch {}
    const err = new Error(`GitHub: ${msg}`) as Error & { status: number };
    err.status = res.status;
    throw err;
  }
  return res.status === 204 ? null : res.json();
};

const utf8ToB64 = (s: string) => {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};
const b64ToUtf8 = (b: string) => {
  const bin = atob(b.replace(/\n/g, ""));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
};

/** The SHA git itself assigns to a file's content, so local and remote files can be compared exactly. */
export const gitBlobSha = async (content: string) => {
  const body = new TextEncoder().encode(content);
  const header = new TextEncoder().encode(`blob ${body.length}\0`);
  const all = new Uint8Array(header.length + body.length);
  all.set(header); all.set(body, header.length);
  const hash = await crypto.subtle.digest("SHA-1", all);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
};

export const getUser = (token: string) => gh(token, "/user") as Promise<{ login: string; avatar_url: string }>;

export const listRepos = (token: string) =>
  gh(token, "/user/repos?per_page=100&sort=updated") as Promise<{ name: string; owner: { login: string }; default_branch: string; private: boolean; html_url: string }[]>;

export const createRepo = (token: string, name: string, isPrivate: boolean) =>
  gh(token, "/user/repos", { method: "POST", body: JSON.stringify({ name, private: isPrivate, auto_init: true }) }) as Promise<{ name: string; owner: { login: string }; default_branch: string; html_url: string }>;

export const listBranches = async (c: Omit<GitHubConfig, "branch">) =>
  ((await gh(c.token, `/repos/${c.owner}/${c.repo}/branches?per_page=100`)) as { name: string }[]).map((b) => b.name);

const headCommit = async (c: GitHubConfig) => {
  const ref = await gh(c.token, `/repos/${c.owner}/${c.repo}/git/ref/heads/${encodeURIComponent(c.branch)}`);
  return ref.object.sha as string;
};

export const getRemoteFiles = async (c: GitHubConfig): Promise<{ commit: string; files: RemoteFile[] }> => {
  const commit = await headCommit(c);
  const tree = await gh(c.token, `/repos/${c.owner}/${c.repo}/git/trees/${commit}?recursive=1`);
  return { commit, files: tree.tree.filter((t: any) => t.type === "blob").map((t: any) => ({ path: t.path, sha: t.sha, size: t.size })) };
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

/** Commit the whole local project as the new state of the branch (deleted local files are deleted remotely). */
export const pushFiles = async (c: GitHubConfig, local: { path: string; content: string }[], message: string) => {
  const parent = await headCommit(c);
  const tree = await Promise.all(local.map(async (f) => {
    const blob = await gh(c.token, `/repos/${c.owner}/${c.repo}/git/blobs`, { method: "POST", body: JSON.stringify({ content: utf8ToB64(f.content), encoding: "base64" }) });
    return { path: f.path, mode: "100644", type: "blob", sha: blob.sha };
  }));
  const newTree = await gh(c.token, `/repos/${c.owner}/${c.repo}/git/trees`, { method: "POST", body: JSON.stringify({ tree }) });
  const commit = await gh(c.token, `/repos/${c.owner}/${c.repo}/git/commits`, { method: "POST", body: JSON.stringify({ message, tree: newTree.sha, parents: [parent] }) });
  await gh(c.token, `/repos/${c.owner}/${c.repo}/git/refs/heads/${encodeURIComponent(c.branch)}`, { method: "PATCH", body: JSON.stringify({ sha: commit.sha }) });
  return commit as { sha: string; html_url: string };
};

const BINARY_EXT = /\.(png|jpe?g|gif|webp|ico|bmp|mp3|wav|ogg|mp4|webm|glb|woff2?|ttf|otf|zip|pdf|jar|exe)$/i;

export const pullFiles = async (c: GitHubConfig) => {
  const { files } = await getRemoteFiles(c);
  const skipped: string[] = [];
  const text = files.filter((f) => { const ok = !BINARY_EXT.test(f.path) && f.size <= 1_000_000; if (!ok) skipped.push(f.path); return ok; });
  const out = await Promise.all(text.map(async (f) => {
    const blob = await gh(c.token, `/repos/${c.owner}/${c.repo}/git/blobs/${f.sha}`);
    return { path: f.path, content: b64ToUtf8(blob.content) };
  }));
  return { files: out, skipped };
};

export const listCommits = async (c: GitHubConfig) =>
  ((await gh(c.token, `/repos/${c.owner}/${c.repo}/commits?sha=${encodeURIComponent(c.branch)}&per_page=10`)) as any[])
    .map((x) => ({ sha: x.sha as string, message: x.commit.message as string, author: x.commit.author?.name as string, date: x.commit.author?.date as string, url: x.html_url as string }));
