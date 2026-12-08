// src/engine/gemini-client.ts — Gemini API wrapper for image editing

import {
  GoogleGenAI,
  PartMediaResolutionLevel,
  ThinkingLevel,
  type GoogleGenAIInteraction,
} from "@google/genai";
import * as fs from "node:fs";
import * as path from "node:path";
import type { GeminiConfig, UsageMetadata } from "./types.js";
import type {
  ImageEditStage,
  ImageProviderAdapter,
  ProviderEditFailure,
  ProviderEditInput,
  ProviderEditResult,
} from "./provider-types.js";
import {
  DEFAULT_PROVIDER_TIMEOUT_MS,
  normalizeProviderFailure,
} from "./provider-types.js";
import {
  ImageValidationError,
  validateImageOutput,
} from "./image-validation.js";

type SupportedMimeType = "image/png" | "image/jpeg" | "image/webp";

/** Result returned from a Gemini image editing call. */
export interface EditImageResult {
  imageBuffer: Buffer;
  responseText?: string;
  responseId?: string;
  modelVersion?: string;
  usageMetadata?: UsageMetadata;
  finishReason?: string;
}

/** Interface for image editing clients, enabling DI and future provider swapping. */
export interface ImageEditClient {
  editImage(
    imageInput: Buffer | string,
    prompt: string,
    config?: GeminiConfig,
    referenceImages?: readonly Buffer[],
  ): Promise<EditImageResult>;
}

/** Default Gemini configuration — uses the fast flash model with no aspect ratio override. */
export const DEFAULT_GEMINI_CONFIG: GeminiConfig = {
  model: "gemini-nano-banana-2.1",
  // aspectRatio intentionally omitted — API will match input image's ratio
};

const MAX_IMAGE_SIZE = 20 * 1024 * 1024; // 20 MB
const API_TIMEOUT_MS = 60_000; // 60 seconds

export interface GeminiClientOptions {
  /** Per-request deadline. Direct legacy callers retain the 60-second default. */
  timeoutMs?: number;
}

const GEMINI_POLICY_REASONS = new Set([
  "SAFETY",
  "IMAGE_SAFETY",
  "PROHIBITED_CONTENT",
  "IMAGE_PROHIBITED_CONTENT",
  "BLOCKLIST",
  "SPII",
  "MODEL_ARMOR",
  "JAILBREAK",
]);

function policyReason(
  finishReason?: string,
  blockReason?: string,
): string | undefined {
  return [finishReason, blockReason].find(
    reason => reason !== undefined && GEMINI_POLICY_REASONS.has(reason),
  );
}

function isGeminiTransportTimeout(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if ("cause" in error && error.cause instanceof Error && error.cause !== error
    && isGeminiTransportTimeout(error.cause)) return true;

  const name = error.name.toLowerCase();
  const code = "code" in error && typeof error.code === "string"
    ? error.code.toLowerCase()
    : undefined;
  return ["aborterror", "timeouterror", "apiconnectiontimeouterror"].includes(name)
    || ["etimedout", "deadline_exceeded"].includes(code ?? "");
}

export class GeminiNoImageError extends Error {
  public readonly policyReason: string | undefined;

  constructor(
    public readonly finishReason?: string,
    _responseText?: string,
    public readonly blockReason?: string,
  ) {
    const reasons = [
      finishReason ? `finishReason: ${finishReason}` : undefined,
      blockReason ? `blockReason: ${blockReason}` : undefined,
    ].filter((reason): reason is string => reason !== undefined);
    const detail = reasons.length > 0 ? ` (${reasons.join(", ")})` : "";
    super(`Gemini did not return an image${detail}`);
    this.name = "GeminiNoImageError";
    this.policyReason = policyReason(finishReason, blockReason);
  }
}

/** Stable signal for an SDK transport deadline expiring. */
export class GeminiTimeoutError extends Error {
  public readonly code = "GEMINI_TIMEOUT";

  constructor() {
    super("Gemini API call timed out");
    this.name = "GeminiTimeoutError";
  }
}

/** Wraps the @google/genai SDK for image editing operations. */
export class GeminiClient implements ImageEditClient {
  private client: GoogleGenAI;
  private readonly timeoutMs: number;

  constructor(apiKey?: string, options: GeminiClientOptions = {}) {
    this.timeoutMs = options.timeoutMs ?? API_TIMEOUT_MS;
    const httpOptions = {
      apiVersion: "v1beta",
      timeout: this.timeoutMs,
      retryOptions: { attempts: 1 },
    };
    // Only pass apiKey when explicitly provided, so the SDK can fall back
    // to GOOGLE_API_KEY / GEMINI_API_KEY from environment automatically.
    this.client = apiKey
      ? new GoogleGenAI({ apiKey, httpOptions })
      : new GoogleGenAI({ httpOptions });
  }

  /**
   * Edit an image based on a text prompt.
   */
  async editImage(
    imageInput: Buffer | string,
    prompt: string,
    config: GeminiConfig = DEFAULT_GEMINI_CONFIG,
    referenceImages: readonly Buffer[] = [],
  ): Promise<EditImageResult> {
    let imageBuffer: Buffer;

    if (typeof imageInput === "string") {
      const resolved = path.resolve(imageInput);
      if (!fs.existsSync(resolved)) {
        throw new Error(`Image file not found: ${resolved}`);
      }
      imageBuffer = await fs.promises.readFile(resolved);
    } else {
      imageBuffer = imageInput;
    }

    if (imageBuffer.length < 12) {
      throw new Error("Input is too small to be a valid image file");
    }
    if (imageBuffer.length > MAX_IMAGE_SIZE) {
      throw new Error(
        `Image exceeds maximum size of ${MAX_IMAGE_SIZE / (1024 * 1024)} MB`,
      );
    }

    if (config.model === "gemini-nano-banana-3") {
      return this.editNanoBanana3(imageBuffer, prompt, config, referenceImages);
    }

    // Build imageConfig only with fields that are set
    const imageConfig: { aspectRatio?: string; imageSize?: string } = {};
    if (config.aspectRatio) {
      imageConfig.aspectRatio = config.aspectRatio;
    }
    if (config.imageSize) {
      imageConfig.imageSize = config.imageSize;
    }

    const imageParts = [imageBuffer, ...referenceImages].map(bytes => ({
      inlineData: {
        mimeType: this.detectMimeType(bytes),
        data: bytes.toString("base64"),
      },
      ...(config.inputMediaResolution === "ultra_high"
        ? {
            mediaResolution: {
              level: PartMediaResolutionLevel.MEDIA_RESOLUTION_ULTRA_HIGH,
            },
          }
        : {}),
    }));

    const apiPromise = this.client.models.generateContent({
      model: config.model,
      contents: [
        { text: prompt },
        ...imageParts,
      ],
      config: {
        responseModalities: ["TEXT", "IMAGE"],
        ...(Object.keys(imageConfig).length > 0
          ? { imageConfig }
          : {}),
        ...(config.seed !== undefined ? { seed: config.seed } : {}),
        ...(config.abortSignal ? { abortSignal: config.abortSignal } : {}),
        ...(config.thinkingLevel === "high"
          ? {
              thinkingConfig: {
                thinkingLevel: ThinkingLevel.HIGH,
              },
            }
          : {}),
      },
    });

    let response: Awaited<typeof apiPromise>;
    try {
      response = await apiPromise;
    } catch (error) {
      if (isGeminiTransportTimeout(error)) {
        throw new GeminiTimeoutError();
      }
      throw error;
    }

    let resultBuffer: Buffer | null = null;
    let resultText: string | undefined;

    const candidate = response.candidates?.[0];
    for (const part of candidate?.content?.parts ?? []) {
      if (part.thought) continue;
      if (part.text) {
        resultText = part.text;
      } else if (part.inlineData?.data) {
        resultBuffer = Buffer.from(part.inlineData.data, "base64");
      }
    }

    if (!resultBuffer) {
      throw new GeminiNoImageError(
        candidate?.finishReason as string | undefined,
        resultText,
        response.promptFeedback?.blockReason as string | undefined,
      );
    }

    return {
      imageBuffer: resultBuffer,
      responseText: resultText,
      responseId: response.responseId,
      modelVersion: response.modelVersion,
      usageMetadata: response.usageMetadata
        ? {
            promptTokenCount: response.usageMetadata.promptTokenCount,
            candidatesTokenCount: response.usageMetadata.candidatesTokenCount,
            totalTokenCount: response.usageMetadata.totalTokenCount,
          }
        : undefined,
      finishReason: candidate?.finishReason as string | undefined,
    };
  }

  private async editNanoBanana3(
    source: Buffer,
    prompt: string,
    config: GeminiConfig,
    references: readonly Buffer[],
  ): Promise<EditImageResult> {
    // Interactions exposes native PNG selection, which generateContent does not.
    let response: GoogleGenAIInteraction;
    try {
      response = await this.client.interactions.create({
        model: config.model,
        input: [
          { type: "text", text: prompt },
          ...[source, ...references].map(bytes => ({
            type: "image" as const,
            mime_type: this.detectMimeType(bytes),
            data: bytes.toString("base64"),
            ...(config.inputMediaResolution ? { resolution: config.inputMediaResolution } : {}),
          })),
        ],
        store: false,
        response_format: {
          type: "image",
          mime_type: config.outputMimeType ?? "image/png",
          image_size: config.imageSize ?? "2K",
          ...(config.aspectRatio ? { aspect_ratio: config.aspectRatio } : {}),
        },
        generation_config: {
          thinking_level: "high",
          ...(config.seed !== undefined ? { seed: config.seed } : {}),
        },
      }, {
        timeout: this.timeoutMs,
        maxRetries: 0,
        signal: config.abortSignal,
        headers: { "Api-Revision": "2026-05-20" },
      });
    } catch (error) {
      if (isGeminiTransportTimeout(error)) throw new GeminiTimeoutError();
      throw error;
    }
    const image = response.output_image;
    if (response.status !== "completed" || !image?.data) {
      throw new GeminiNoImageError(response.status);
    }
    return {
      imageBuffer: Buffer.from(image.data, "base64"),
      responseText: response.output_text,
      responseId: response.id,
      usageMetadata: response.usage ? {
        promptTokenCount: response.usage.total_input_tokens,
        candidatesTokenCount: response.usage.total_output_tokens,
        totalTokenCount: response.usage.total_tokens,
      } : undefined,
    };
  }

  private detectMimeType(buffer: Buffer): SupportedMimeType {
    // PNG: 89 50 4E 47
    if (buffer[0] === 0x89 && buffer[1] === 0x50) return "image/png";
    // JPEG: FF D8
    if (buffer[0] === 0xff && buffer[1] === 0xd8) return "image/jpeg";
    // WebP: RIFF....WEBP
    if (
      buffer[0] === 0x52 &&
      buffer[1] === 0x49 &&
      buffer[2] === 0x46 &&
      buffer[3] === 0x46 &&
      buffer[8] === 0x57 &&
      buffer[9] === 0x45 &&
      buffer[10] === 0x42 &&
      buffer[11] === 0x50
    ) {
      return "image/webp";
    }
    return "image/png"; // Default fallback
  }
}

export const DEFAULT_GEMINI_PROVIDER_MODELS = {
  normal: "gemini-nano-banana-2.1",
  "extend-cleanup": "gemini-3.1-flash-image",
  "extend-outpaint": "gemini-3.1-flash-image",
} as const;

export interface GeminiImageProviderOptions {
  client?: Pick<GeminiClient, "editImage">;
  timeoutMs?: number;
  models?: Partial<Record<ImageEditStage, GeminiConfig["model"]>>;
  /** Applied only to normal generation; extend stages deliberately omit it. */
  seed?: number;
}

const SAFE_GEMINI_NO_IMAGE_CODES = new Set([
  "NO_IMAGE",
  "RECITATION",
  "IMAGE_RECITATION",
  "OTHER",
  "IMAGE_OTHER",
]);

function geminiImageFailure(
  model: string,
  error: ImageValidationError,
): ProviderEditFailure {
  return {
    outcome: "invalid_image",
    provider: "gemini",
    requestedModel: model,
    safeCode: error.code,
  };
}

/** Production Gemini adapter with the quality profile proven by the bake-off. */
export class GeminiImageProvider implements ImageProviderAdapter {
  readonly provider = "gemini" as const;
  readonly model: string;
  private readonly client: Pick<GeminiClient, "editImage">;
  private readonly models: Record<ImageEditStage, GeminiConfig["model"]>;
  private readonly seed: number | undefined;

  constructor(apiKey: string, options: GeminiImageProviderOptions = {}) {
    this.models = {
      normal: options.models?.normal ?? DEFAULT_GEMINI_PROVIDER_MODELS.normal,
      "extend-cleanup": options.models?.["extend-cleanup"]
        ?? DEFAULT_GEMINI_PROVIDER_MODELS["extend-cleanup"],
      "extend-outpaint": options.models?.["extend-outpaint"]
        ?? DEFAULT_GEMINI_PROVIDER_MODELS["extend-outpaint"],
    };
    this.model = this.models.normal;
    this.seed = options.seed;
    this.client = options.client
      ?? new GeminiClient(apiKey, {
        timeoutMs: options.timeoutMs ?? DEFAULT_PROVIDER_TIMEOUT_MS,
      });
  }

  async editImage(input: ProviderEditInput): Promise<ProviderEditResult> {
    const model = this.models[input.output.stage];
    const aspectRatio = input.output.aspectRatio === "source"
      ? undefined
      : input.output.aspectRatio as GeminiConfig["aspectRatio"];
    if (input.abort?.signal.aborted) {
      return normalizeProviderFailure("gemini", model, undefined, {
        abort: input.abort,
      });
    }

    try {
      const result = await this.client.editImage(input.source.bytes, input.prompt, {
        model,
        ...(aspectRatio ? { aspectRatio } : {}),
        imageSize: model === "gemini-nano-banana-3" || input.output.stage !== "normal" ? "2K" : "1K",
        ...(model === "gemini-nano-banana-3" ? { outputMimeType: "image/png" as const } : {}),
        thinkingLevel: "high",
        inputMediaResolution: "ultra_high",
        ...(input.output.stage === "normal" && this.seed !== undefined
          ? { seed: this.seed }
          : {}),
        ...(input.abort ? { abortSignal: input.abort.signal } : {}),
      }, input.references?.map(reference => reference.bytes));
      try {
        const image = await validateImageOutput(
          result.imageBuffer,
          input.source,
          input.output,
        );
        if (model === "gemini-nano-banana-3" && image.mimeType !== "image/png") {
          return geminiImageFailure(model, new ImageValidationError("mime_mismatch"));
        }
        return {
          outcome: "successful",
          provider: "gemini",
          requestedModel: model,
          resolvedModel: result.modelVersion,
          image,
          responseText: result.responseText,
          requestId: result.responseId,
          usage: result.usageMetadata
            ? {
                inputTokens: result.usageMetadata.promptTokenCount,
                outputTokens: result.usageMetadata.candidatesTokenCount,
                totalTokens: result.usageMetadata.totalTokenCount,
              }
            : undefined,
          finishReason: result.finishReason,
          ...(input.output.stage === "normal" && this.seed !== undefined
            ? { seed: this.seed }
            : {}),
        };
      } catch (error) {
        if (error instanceof ImageValidationError) {
          return geminiImageFailure(model, error);
        }
        throw error;
      }
    } catch (error) {
      if (error instanceof GeminiNoImageError) {
        if (error.policyReason) {
          return {
            outcome: "refusal",
            provider: "gemini",
            requestedModel: model,
            safeCode: error.policyReason,
          };
        }
        return {
          outcome: "no_image",
          provider: "gemini",
          requestedModel: model,
          safeCode: error.finishReason
            && SAFE_GEMINI_NO_IMAGE_CODES.has(error.finishReason)
            ? error.finishReason
            : undefined,
        };
      }
      return normalizeProviderFailure("gemini", model, error, {
        abort: input.abort,
      });
    }
  }
}
