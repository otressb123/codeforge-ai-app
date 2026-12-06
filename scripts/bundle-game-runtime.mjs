import { build } from "esbuild";

// Regenerate after upgrading Three.js; no remote imports survive in the output.
await build({
  entryPoints: ["scripts/game-runtime-entry.ts"],
  outfile: "src/lib/gameRuntime.generated.js",
  bundle: true,
  format: "iife",
  globalName: "CodeForgeGameRuntime",
  platform: "browser",
  target: "es2020",
  minify: true,
  legalComments: "inline",
});