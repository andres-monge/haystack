import { afterEach, expect, it } from "vitest";
import request from "supertest";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { createOriginalsApp } from "../../src/server/originals-app.js";
import { resetImageCache, resetStateDir, setStateDir } from "../../src/server/image-rotation.js";
let temp: string;
afterEach(() => {
  resetImageCache();
  resetStateDir();
  if (temp) fs.rmSync(temp, { recursive: true, force: true });
});
it("serves original bytes, rotates at local midnight and exposes no generation routes", async () => {
  temp = fs.mkdtempSync(path.join(os.tmpdir(), "haystack-originals-"));
  setStateDir(temp);
  fs.writeFileSync(path.join(temp, "a.png"), "original-a");
  fs.writeFileSync(path.join(temp, "b.png"), "original-b");
  let now = new Date("2026-12-16T22:59:00Z");
  const app = createOriginalsApp({ imageDir: temp, timezone: "Europe/Madrid", now: () => now });
  const first = await request(app).get("/api/latest").expect(200);
  expect(first.body.imageUrl).toBe("/api/originals/a.png");
  const image = await request(app).get(first.body.imageUrl).expect(200);
  expect(image.body.toString()).toBe("original-a");
  expect((await request(app).get("/api/latest")).body.metadata.id).toBe(first.body.metadata.id);
  now = new Date("2026-12-16T23:00:00Z");
  expect((await request(app).get("/api/latest")).body.imageUrl).toBe("/api/originals/b.png");
  for (const route of ["generate", "scheduler/trigger", "scheduler/resume", "override", "extend-artwork"]) {
    await request(app).post(`/api/${route}`).expect(404);
  }
  await request(app).get("/api/originals/rotation-state.json").expect(404);
  expect((await request(app).get("/api/scheduler/status")).body).toEqual({ running: false, mode: "originals" });
});
