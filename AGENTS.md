# Architecture rules

- Keep sculpt skinning and animation construction in `src/lib/autoRig.ts`, shared by posing and GLB export, so both use identical bone indices.
- Keep versioned sculpt project serialization and validation in `src/lib/sculptProject.ts`, shared by device saves and downloadable backups, so both restore the same geometry and rig state.
- Keep standalone game HTML generation in `src/lib/gameExport.ts`, shared by sculpt and scene exports, so playback controls and animation handling do not drift.
- Bundle offline game dependencies with `scripts/bundle-game-runtime.mjs` and regenerate after Three.js upgrades; embed the generated runtime in downloads so no CDN is needed to play.
- Keep project file-tree operations (search, read/write, mkdir, rm, path normalization) in `src/lib/vfs.ts`, shared by Search and Terminal, so both act on the same real project files.

- GitHub access must use per-user App User Connectors with authenticated server-side credential storage; until configured, keep remote actions disabled rather than simulating success.
