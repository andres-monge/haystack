// A credential-free kiosk: no pipeline, weather provider, or story services.
import express from "express";
import * as path from "node:path";
import * as fs from "node:fs";
import { getDateString, getImageForToday } from "./image-rotation.js";

export function createOriginalsApp(config: {
  imageDir: string;
  timezone: string;
  now?: () => Date;
}) {
  const app = express();
  const imageDir = path.resolve(config.imageDir);
  app.get("/kiosk", (_req, res) => {
    res.sendFile(path.resolve("public/kiosk.html"));
  });
  app.get("/api/scheduler/status", (_req, res) => {
    res.json({ running: false, mode: "originals" });
  });
  app.get("/api/latest", (_req, res) => {
    res.set("Cache-Control", "no-store");
    const now = config.now?.() ?? new Date();
    const image = getImageForToday(imageDir, config.timezone, now);
    if (!image) {
      res.status(404).json({ error: "No original artwork available" });
      return;
    }
    const filename = path.basename(image);
    res.json({
      metadata: { id: `original-${getDateString(now, config.timezone)}-${filename}` },
      imageUrl: `/api/originals/${encodeURIComponent(filename)}`,
    });
  });
  // Serve image files only; never expose artwork sidecars or arbitrary paths.
  app.get("/api/originals/:filename", (req, res) => {
    const filename = req.params.filename;
    if (filename !== path.basename(filename) || filename.startsWith(".")
      || !/\.(png|jpe?g|webp)$/i.test(filename)) {
      res.sendStatus(404);
      return;
    }
    try {
      const entry = fs.lstatSync(path.join(imageDir, filename));
      if (!entry.isFile() || entry.isSymbolicLink()) {
        res.sendStatus(404);
        return;
      }
    } catch {
      res.sendStatus(404);
      return;
    }
    res.sendFile(filename, { root: imageDir, dotfiles: "deny" });
  });
  return app;
}
