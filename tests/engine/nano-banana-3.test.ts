import { afterEach, describe, expect, it, vi } from "vitest";
import { GeminiClient, GeminiImageProvider } from "../../src/engine/gemini-client.js";
import { validateImage } from "../../src/engine/image-validation.js";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADklEQVR4nGP4z8DwHwQBEPgD/U6VwW8AAAAASUVORK5CYII=", "base64");

afterEach(() => vi.unstubAllGlobals());

describe("Nano Banana 3 production transport", () => {
  it("sends 2K/high/PNG and original-first references through the real SDK without retries", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      id: "nb3-request", status: "completed", model: "gemini-nano-banana-3",
      steps: [{ type: "model_output", content: [{ type: "image", mime_type: "image/png", data: PNG.toString("base64") }] }],
      usage: { total_input_tokens: 100, total_output_tokens: 1680, total_tokens: 1780 },
    }), { headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetch);
    const provider = new GeminiImageProvider("test-key", {
      models: { normal: "gemini-nano-banana-3" }, timeoutMs: 180_000,
    });
    const source = await validateImage(PNG);
    const sharp = (await import("sharp")).default;
    const previous = await validateImage(await sharp(PNG).resize(16, 9).png().toBuffer());
    const result = await provider.editImage({ source, references: [previous], prompt: "Keep the source style", output: { stage: "normal", aspectRatio: "source" } });
    expect(result).toMatchObject({ outcome: "successful", requestedModel: "gemini-nano-banana-3", requestId: "nb3-request", image: { mimeType: "image/png" }, usage: { inputTokens: 100, outputTokens: 1680 } });
    expect(fetch).toHaveBeenCalledTimes(1);
    const request = fetch.mock.calls[0][0] as Request;
    expect(request.url).toContain("/v1beta/interactions");
    expect(request.headers.get("api-revision")).toBe("2026-05-20");
    const body = await request.json();
    expect(body).toMatchObject({ model: "gemini-nano-banana-3", store: false, response_format: { type: "image", mime_type: "image/png", image_size: "2K" }, generation_config: { thinking_level: "high" } });
    expect(body.response_format).not.toHaveProperty("aspect_ratio");
    expect(body.input.filter((part: { type: string }) => part.type === "image").map((part: { data: string }) => part.data)).toEqual([source.bytes.toString("base64"), previous.bytes.toString("base64")]);
    expect(body.input.filter((part: { type: string }) => part.type === "image").every((part: { resolution: string }) => part.resolution === "ultra_high")).toBe(true);
  });

  it("does not retry a provider error before allowing the chain to fall back", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { code: 503, message: "unavailable" } }), { status: 503, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetch);
    const provider = new GeminiImageProvider("test-key", { models: { normal: "gemini-nano-banana-3" } });
    const result = await provider.editImage({ source: await validateImage(PNG), prompt: "night", output: { stage: "normal", aspectRatio: "source" } });
    expect(result.outcome).toBe("provider_error");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("rejects a non-PNG response instead of publishing it under the PNG profile", async () => {
    const sharp = (await import("sharp")).default;
    const jpeg = await sharp(PNG).jpeg().toBuffer();
    const provider = new GeminiImageProvider("test-key", {
      models: { normal: "gemini-nano-banana-3" },
      client: { editImage: async () => ({ imageBuffer: jpeg }) },
    });
    await expect(provider.editImage({ source: await validateImage(PNG), prompt: "night", output: { stage: "normal", aspectRatio: "source" } }))
      .resolves.toMatchObject({ outcome: "invalid_image", safeCode: "mime_mismatch" });
  });

  it("normalizes the Interactions transport timeout for fallback", async () => {
    const fetch = vi.fn().mockRejectedValue(new DOMException("timeout", "TimeoutError"));
    vi.stubGlobal("fetch", fetch);
    const provider = new GeminiImageProvider("test-key", { models: { normal: "gemini-nano-banana-3" } });
    await expect(provider.editImage({ source: await validateImage(PNG), prompt: "night", output: { stage: "normal", aspectRatio: "source" } }))
      .resolves.toMatchObject({ outcome: "provider_timeout" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
