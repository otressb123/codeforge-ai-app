import { describe, it, expect } from "vitest";
import { gitBlobSha, diffFiles } from "@/lib/github";

describe("github sync", () => {
  it("computes the same blob SHA git does", async () => {
    // `printf 'hello\n' | git hash-object --stdin`
    expect(await gitBlobSha("hello\n")).toBe("ce013625030ba8dba906f756967f9e9ca394464a");
  });
  it("lists added, modified and deleted files against the remote", async () => {
    const same = await gitBlobSha("a");
    const changes = await diffFiles(
      [{ path: "a.txt", content: "a" }, { path: "b.txt", content: "changed" }, { path: "new.txt", content: "" }],
      [{ path: "a.txt", sha: same, size: 1 }, { path: "b.txt", sha: "x", size: 1 }, { path: "gone.txt", sha: "y", size: 1 }],
    );
    expect(changes).toEqual([
      { path: "b.txt", status: "modified" },
      { path: "gone.txt", status: "deleted" },
      { path: "new.txt", status: "added" },
    ]);
  });
});
