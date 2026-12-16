# Haystack — Living Art Wallpaper

Local Node.js artwork engine with a React Lab, native Sony Android TV screensaver,
and Raspberry Pi HDMI fallback. Display mode can rotate untouched originals
without AI usage, or use separately authorized image/story generation.

## Find context before acting

- Read the relevant guide below and inspect the implementation before asking for
  setup facts already in the repository. Treat dated observations as evidence to
  verify, not permanent device addresses, versions or authorization.
- For a stale TV image, Home/Back failure, or screensaver issue, start with the
  native Sony/Projectivy guide. Determine which display path is active before
  diagnosing the Pi or changing the server.

| Task | Start here |
|------|------------|
| Sony KD-55XE8096, Projectivy Home override, native Haystack DreamService, remote exit, recovery | [TV integration](docs/tv-integration.md), [Android TV app](android-tv/README.md) |
| Daily untouched artwork, paused AI usage, installed household launcher | [Originals-only operation](docs/originals-only.md), `src/server/start-originals.ts` |
| Generation models/configuration, launchd templates, Pi HDMI 1 fallback | [Server and Pi operations](docs/server-and-pi-operations.md) |
| Pi stale image / Mac LAN address | [Verified LAN recovery](docs/solutions/integration-issues/raspberry-pi-kiosk-hardcoded-mac-ip.md) |
| Daily stories, continuity, retry/export, public-note contracts | [Daily stories](docs/daily-stories.md) |
| Domain vocabulary / prior fixes | [CONCEPTS.md](CONCEPTS.md), `docs/solutions/` |
| Build roadmap | `.claude/tasks/tasks.md`, then relevant task details in `.claude/tasks/{1..11}.json`; update completed build tasks |

## Household operating boundaries

- Preserve the user's current AI pause/display mode. A working TV display must
  not require image generation, story preparation, paid test calls, or restoring
  the hourly trigger. Read the installed runtime configuration before changes.
- Preserve Projectivy's accepted Home override, native screensaver selection,
  five-minute delay, household apps, and Pi fallback unless the task changes them.
- Use live TV actions within the user's authorized scope and availability.
  Historical trials and recovery commands are not standing authorization.
- Keep credentials, signing keys, APKs and raw TV diagnostics out of Git; use
  ignored `tv-local/` for private TV evidence. Never use the live vault for smoke
  tests or change Carson schedules as an implementation side effect.

## Solo-project Git workflow

- This is a solo project. Pull requests are not required; commit and push verified task changes directly to `main`.
- Use the existing checkout and `main` for new work when `main` has no uncommitted changes. Do not create a new branch or worktree by default.
- If `main` already has uncommitted work, preserve it and use a separate branch for the new task; never reset, discard or include unrelated changes.
- Existing feature-branch work can be completed and integrated into `main` after verification. A skill's branch/PR defaults do not override these user instructions.
- Direct-to-main permission does not itself authorize deployment or unrelated live changes. Follow the scope and deployment authorization given in the conversation.

## Build, run and verify

```bash
npm run build        # TypeScript
npm run test:run     # Vitest single pass
npm run lab          # Express + Vite; generation-capable mode
npx tsx src/server/start-originals.ts  # credential-free daily originals
```

Run checks appropriate to the changed behavior. For presentation changes, verify
both clients: Pi `/kiosk` and the native Sony app's strict `/api/latest` contract
(safe IDs and `/api/outputs/<id>` URLs). Endpoint health alone does not establish
what the physical TV displays or whether its remote exit works.

## Code style

- ES modules only — use `import`/`export`, never `require`
- Use `.js` extensions in relative imports (TypeScript NodeNext resolution)
- Strict TypeScript — no implicit `any`
- Prefer `node:` prefix for built-in modules (`import * as fs from "node:fs"`)

## Architecture

TypeScript/Node.js ES modules, `@google/genai`, Vitest and `tsx`; Android TV is
Java/Gradle (see its README for build/signing/verification).

The engine uses Node APIs and holds credentials; it cannot run in browsers.
The React Lab communicates through the local Express API.

```
src/engine/     — scenario → prompt → provider → output
src/storage/    — images and metadata sidecars
src/config/     — environment configuration
src/cli/        — scheduled generation CLI
src/story/      — daily writer, references and public-note handoffs
src/weather/    — Open-Meteo provider (no key), WMO codes, swappable interface
src/server/     — generation API and separate originals-only entry point
lab-ui/         — React/Vite prompt iteration
android-tv/     — native Sony DreamService and artwork cache
public/kiosk.html — Pi browser display
```

## Key design rules

- Daily stories and their images must contain no children, babies, teenagers or other minors. Every human character and background person must be an adult (18+); this overrides reference-image continuity.
- Every generation saves a metadata JSON sidecar alongside the image
- Metadata must be JSON-safe — use ISO 8601 strings for dates, not Date objects
- Purge policy: keep last N outputs (default 24), delete older
- Aspect ratio: omit `aspectRatio` config to let API match the input image's ratio

Story mode is opt-in. Existing household activation does not authorize changing
other schedules; preserve the current operating mode and follow the story guide.
