import { describe, it, expect } from "vitest";
import { buildGameHTML } from "@/lib/gameExport";

describe("offline game downloads", () => {
  it("embeds the game data and runtime instead of loading remote modules", () => {
    const html = buildGameHTML(new Uint8Array([103, 108, 84, 70]).buffer);
    expect(html).toContain('atob("Z2xURg==")');
    expect(html).toContain("CodeForgeGameRuntime");
    expect(html).not.toMatch(/<script[^>]+src\s*=/i);
    expect(html).not.toContain('type="importmap"');
    expect(html).not.toMatch(/import\s+.*from\s*["']https?:/);
  });
});