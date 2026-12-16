// A credential-free kiosk: no pipeline, weather provider, or story services.
import express from "express";
import * as path from "node:path";
import * as fs from "node:fs";
import { createHash } from "node:crypto";
import { getDateString, getImageForToday } from "./image-rotation.js";

export function createOriginalsApp(config: {
  imageDir: string;
  timezone: string;
  now?: () => Date;
}) {
  const app = express();
  const imageDir = path.resolve(config.imageDir);
  function selection() {
    const now = config.now?.() ?? new Date();
    const image = getImageForToday(imageDir, config.timezone, now);
    if (!image) return null;
    const filename = path.basename(image);
    const suffix = createHash("sha256").update(filename).digest("hex").slice(0, 16);
    return { image, id: `original-${getDateString(now, config.timezone)}-${suffix}` };
  }
  app.get("/kiosk", (_req, res) => {
    res.sendFile(path.resolve("public/kiosk.html"));
  });
  app.get("/api/scheduler/status", (_req, res) => {
    res.json({ running: false, mode: "originals" });
  });
  app.get("/api/latest", (_req, res) => {
    res.set("Cache-Control", "no-store");
    const selected = selection();
    if (!selected) {
      res.status(404).json({ error: "No original artwork available" });
      return;
    }
    res.json({
      metadata: { id: selected.id },
      imageUrl: `/api/outputs/${selected.id}`,
    });
  });
  // Match the native Sony client's strict presentation contract as well as Pi.
  app.get("/api/outputs/:id", (req, res) => {
    const selected = selection();
    if (!selected || req.params.id !== selected.id) {
      res.sendStatus(404);
      return;
    }
    res.sendFile(selected.image);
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
