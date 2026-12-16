// Intentionally does not load .env.local or import AI generation services.
import * as path from "node:path";
import { createOriginalsApp } from "./originals-app.js";

const app = createOriginalsApp({
  imageDir: process.env.HAYSTACK_IMAGE_DIR || path.resolve("artwork"),
  timezone: process.env.HAYSTACK_TIMEZONE || "Europe/Madrid",
});
const port = Number(process.env.HAYSTACK_LAB_PORT || 4321);
const host = process.env.HAYSTACK_BIND_HOST || "127.0.0.1";
const server = app.listen(port, host, () => {
  console.log(`Haystack originals-only kiosk running at http://${host}:${port}; AI generation disabled`);
});
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
