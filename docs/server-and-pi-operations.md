# Generation server and Pi operations reference

These are generation-mode defaults and the Pi HDMI fallback setup, moved from
AGENTS.md. They do not describe the current household display mode by themselves.
For the native Sony/Projectivy screensaver read [TV integration](tv-integration.md).
For the current no-AI display and custom installed launcher read
[originals-only operation](originals-only.md) before running installer or trigger commands.
The generation chain below is the configured chain when AI mode is authorized.
Do not reinstall launchd templates over the private household launcher as a display fix.

## Gemini models

| Model | ID | Use case |
|-------|----|----------|
| Nano Banana 3 | `gemini-nano-banana-3` | Deployed hourly/story primary: 2K, high thinking, native PNG via Interactions |
| Nano Banana 2.1 | `gemini-nano-banana-2.1` | Default -- hourly/story fallback (1K), improved reference consistency |
| Flash Lite Image | `gemini-3.1-flash-lite-image` | Optional -- fast, cheapest, single-image edits (1K only) |
| 3.1 Flash Image | `gemini-3.1-flash-image` | Extend artwork (2K default), thinking mode |
| Pro Image | `gemini-3-pro-image` | High quality, up to 4K |
| Flash Image (retiring) | `gemini-2.5-flash-image` | Retires October 2026; migrate before then |

The deployed production chain is Gemini `gemini-nano-banana-3` at 2K/high thinking
with native PNG output, then OpenAI `gpt-image-2.6-sunburst` at medium quality,
then xAI. This deployment sets `HAYSTACK_MODEL=gemini-nano-banana-3` and
`HAYSTACK_IMAGE_PROVIDER_ORDER=gemini,openai,xai` explicitly; unset configuration
retains the older defaults below. Nano Banana 3 uses the Interactions API and
requires `@google/genai` 2.0.0 or newer; other Gemini models retain generateContent.

## Environment variables

```
GOOGLE_API_KEY or GEMINI_API_KEY  — Direct Gemini API key.
OPENAI_API_KEY                    — Direct OpenAI API key.
XAI_API_KEY                       — Direct xAI API key.
HAYSTACK_IMAGE_PROVIDER_ORDER     — Optional unique subset/order; defaults to available keys in openai,gemini,xai order.
HAYSTACK_OUTPUT_DIR               — Output directory (default: ~/.haystack/outputs)
HAYSTACK_MODEL                    — Gemini model ID (default: gemini-nano-banana-2.1)
HAYSTACK_EXTEND_MODEL             — Gemini model for /extend-artwork (default: gemini-3.1-flash-image)
HAYSTACK_ASPECT_RATIO             — Optional, omit to match input
HAYSTACK_SEED                     — Optional, for reproducible outputs
HAYSTACK_MAX_OUTPUTS              — Max stored outputs (default: 24)
HAYSTACK_LAB_PORT                 — Lab UI server port (default: 4321)
HAYSTACK_BIND_HOST                — Server bind address (default: 127.0.0.1, use 0.0.0.0 for LAN)
HAYSTACK_IMAGE_DIR                — Folder of base artworks for daily rotation
HAYSTACK_LAT                      — Latitude for scheduled weather fetch
HAYSTACK_LON                      — Longitude for scheduled weather fetch
HAYSTACK_TIMEZONE                 — IANA timezone (e.g., Europe/Madrid)
HAYSTACK_ACTIVE_START             — Hour (0–23) when scheduler starts (inclusive, e.g., 9)
HAYSTACK_ACTIVE_END               — Hour (0–23) when scheduler stops (exclusive, e.g., 21)
```

## Raspberry Pi kiosk setup

The Pi runs zero application code — it's Chromium in kiosk mode pointing at the Mac's Express server over LAN.

**Hardware:** Raspberry Pi 4, micro-HDMI (use HDMI0 — closest to USB-C power port), ethernet.

**OS:** Raspberry Pi OS (64-bit) with Desktop, flashed via Raspberry Pi Imager. Configure hostname (`haystack`), SSH, and user account in Imager settings before flashing.

**SSH access from Mac:**
```bash
ssh-copy-id andresm@haystack.local   # one-time, then passwordless
ssh andresm@haystack.local
```

**Kiosk configuration — two files:**

System autostart (`/etc/xdg/labwc/autostart`) — strip default desktop, keep only kanshi:
```
/usr/bin/kanshi &
/usr/bin/lxsession-xdg-autostart
```

User autostart (`~/.config/labwc/autostart`) — Chromium kiosk:
```
unclutter -idle 0 &
chromium --kiosk --noerrdialogs --disable-infobars --no-first-run --check-for-update-interval=31536000 --disable-features=Translate --password-store=basic --ozone-platform=wayland --enable-features=OverlayScrollbar --start-fullscreen --start-maximized http://<mac-ip>:4321/kiosk &
```

**Critical flags:**
- `--ozone-platform=wayland` — required, Chromium renders blank white without it
- `--password-store=basic` — prevents keyring popup on first boot
- Binary is `chromium`, not `chromium-browser` (Debian/RPi OS naming)
- Use Mac's IP address (`192.168.0.20`), not mDNS hostname — Pi may not resolve `.local`
- On the primary SSID, set macOS **Private Wi-Fi Address** to **Fixed** and reserve `192.168.0.20` for that exact private MAC in the router
- If the TV becomes stale, compare the Mac's current IP/private MAC with the Pi kiosk URL and router reservation; see [the verified recovery guide](solutions/integration-issues/raspberry-pi-kiosk-hardcoded-mac-ip.md)

**Other setup:**
- Disable screen blanking: `sudo raspi-config nonint do_blanking 1`
- Hide cursor: `sudo apt install unclutter` (already in autostart above)
- Screen blanking must be plugged into HDMI0 before powering on
- No green LED on boot = bad SD card flash, re-flash with Imager

**Mac-side:** Run the server with `HAYSTACK_BIND_HOST=0.0.0.0` (set in `.env.local`).

## launchd (Phase A4)

Auto-start the server on login and keep it alive across reboots.

**Install:**
```bash
./scripts/launchd-install.sh
```

**Uninstall:**
```bash
./scripts/launchd-uninstall.sh
```

**What it does:**
- `com.haystack.server` — starts Express server on login, restarts on crash
- `com.haystack.hourly` — curls `POST /api/scheduler/trigger` at HH:05 (backup for in-process scheduler), waits up to 660 seconds, and has no curl transport retry

After any file under `launchd/` changes, rerun `./scripts/launchd-install.sh`.
Editing the repository template does not update the installed copy. The install
script verifies `~/Library/LaunchAgents/com.haystack.hourly.plist` contains the
660-second wait and no retry flags.

**Logs:**
```bash
tail -f ~/.haystack/launchd-server.log   # server output
tail -f ~/.haystack/launchd-hourly.log   # hourly trigger output
```

**Troubleshooting:**
- Check status: `launchctl list | grep haystack`
- Verify installed trigger: `grep -A1 -- '--max-time' ~/Library/LaunchAgents/com.haystack.hourly.plist`
- Manual trigger: `curl -X POST http://127.0.0.1:4321/api/scheduler/trigger`
- If server won't start: check `~/.haystack/launchd-server.log` and verify `.env.local` has `GOOGLE_API_KEY`
- The launchd wrapper requires Node.js 20+ and selects the first compatible installed runtime; its startup log records the chosen version
- launchd does not keep a Mac awake through clamshell sleep. Closing a laptop on battery suspends provider requests and JavaScript timers; keep the Mac awake during the active window. A provider attempt longer than the full chain deadline emits a possible sleep/event-loop-suspension warning
- To stop temporarily: `launchctl bootout gui/$(id -u)/com.haystack.server`
- The 660-second curl wait covers one full provider chain with margin. Curl has
  no retry because the server may continue after a client disconnect: a curl
  timeout does not cancel server work. The scheduler mutex and current-hour
  deduplication prevent a repeated backup trigger from starting a duplicate.

## Phased roadmap

- **Phase A1** ✓: Engine + pipeline + CLI
- **A2** ✓: Lab UI + weather integration (Express server, React frontend, Open-Meteo provider)
- **A3**: Wallpaper apply via `desktoppr`
- **A4** ✓: `launchd` server daemon + hourly scheduler
- **Phase B**: macOS Menu Bar app (Electron)
- **Phase C** ✓: Always-on TV kiosk (Raspberry Pi)

## Weather API

Open-Meteo (no API key required). Uses WMO weather codes. Provider interface is abstracted for swapping.

