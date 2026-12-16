# Daily originals without AI usage

Run `npx tsx src/server/start-originals.ts` to serve the existing `/kiosk`
with one untouched artwork per local day. The native Sony DreamService also
uses this server: `/api/latest` returns an ID matching `[A-Za-z0-9_-]+` and
an image URL exactly `/api/outputs/<id>`, as required by its strict client. This separate entry point does not
load credentials, the generation pipeline, story preparation, or weather.
Generation and scheduler mutation endpoints are absent.

It uses `HAYSTACK_IMAGE_DIR` (default `artwork`), `HAYSTACK_TIMEZONE`
(default `Europe/Madrid`), `HAYSTACK_BIND_HOST` (default `127.0.0.1`) and
`HAYSTACK_LAB_PORT` (default `4321`). It does not read `.env.local`.
The kiosk polls locally each minute; it changes at midnight on its next poll.
The existing persistent rotation queue is shared with generation mode.

## Installed household runtime

As of December 16, 2026, the private launcher at
`~/.local/share/haystack-runtime/start-haystack.cjs` supports `mode: "originals"`
in its neighboring `server-config.json`. That branch launches the originals
entry point with no provider credentials. `com.haystack.server` stays enabled;
`com.haystack.hourly` is disabled and unloaded. This persists across logins.
The repository launchd installer does not preserve this custom launcher.

To restore AI generation after explicit authorization, change that runtime
mode back to `live`, restart the server job, and enable/bootstrap the hourly
job. Do not do this merely to restore the kiosk.
