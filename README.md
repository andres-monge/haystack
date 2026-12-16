# Haystack

Living artwork for a macOS wallpaper, native Sony TV screensaver and Raspberry Pi HDMI fallback. The local Node engine generates images using time and weather; a React Lab communicates through Express.

```bash
npm install
npm run build
npm run test:run
npm run lab
```

Copy `.env.example` to `.env.local` and configure at least one image-provider key. Keep credentials server-side. See [AGENTS.md](AGENTS.md) for project guidance and the documentation map.

For the household TV, start with [Sony/Projectivy integration](docs/tv-integration.md).
[Originals-only mode](docs/originals-only.md) displays daily base artwork without AI calls;
[server and Pi operations](docs/server-and-pi-operations.md) covers generation-mode and fallback setup.

[Daily artwork stories](docs/daily-stories.md) adds an opt-in local Codex writer, scheduled original-plus-previous continuity and separate Spanish trailer/committed-progress exports. Live activation and Carson's 08:00 greeting integration are separate steps.
