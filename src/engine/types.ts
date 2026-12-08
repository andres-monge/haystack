// src/engine/types.ts — Shared type definitions for the Haystack engine

import type { ProviderAttemptRecord } from "./provider-chain.js";
import type {
  ConfiguredAspectRatio,
  ImageProviderId,
  SupportedImageMimeType,
} from "./provider-types.js";

export type WeatherSource = "live" | "cache" | "none";

export type SolarPhase =
  | "daylight"
  | "golden-hour"
  | "civil-twilight"
  | "nautical-twilight"
  | "astronomical-twilight"
  | "night";

export type SolarTrend = "rising" | "setting";

export interface Scenario {
  timestampLocal: Date;
  hour: number; // 0-23
  minute?: number; // 0-59
  isDay: boolean;

  // Weather source tracking
  weatherSource?: WeatherSource;

  // Weather (optional — populated from weather provider)
  weatherCode?: number;
  cloudPercent?: number;
  precipProbability?: number;
  temperature?: number; // Celsius
  humidity?: number; // 0-100 %
  windSpeed?: number; // km/h
  windGusts?: number; // km/h
  visibility?: number; // meters
  precipitation?: number; // mm (preceding hour sum)
  rain?: number; // mm (preceding hour sum)
  snowfall?: number; // cm (preceding hour sum)
  snowDepth?: number; // meters
  directRadiation?: number; // W/m² (preceding hour mean)
  diffuseRadiation?: number; // W/m² (preceding hour mean)

  // Sun/moon position (optional — computed via suncalc)
  sunElevation?: number; // degrees (negative = below horizon)
  sunAzimuth?: number; // degrees
  solarPhase?: SolarPhase;
  solarTrend?: SolarTrend;
  moonFraction?: number; // 0-1 illuminated fraction
  moonAltitude?: number; // degrees

  // Sun times (optional)
  sunrise?: Date;
  sunset?: Date;
}

/**
 * JSON-safe version of Scenario for metadata storage.
 * Dates are serialized as ISO strings so types match reality after JSON round-trips.
 */
export interface SerializedScenario {
  timestampLocal: string; // ISO 8601
  hour: number;
  minute?: number;
  isDay: boolean;
  weatherSource?: WeatherSource;
  weatherCode?: number;
  cloudPercent?: number;
  precipProbability?: number;
  temperature?: number;
  humidity?: number;
  windSpeed?: number;
  windGusts?: number;
  visibility?: number;
  precipitation?: number;
  rain?: number;
  snowfall?: number;
  snowDepth?: number;
  directRadiation?: number;
  diffuseRadiation?: number;
  sunElevation?: number;
  sunAzimuth?: number;
  solarPhase?: SolarPhase;
  solarTrend?: SolarTrend;
  moonFraction?: number;
  moonAltitude?: number;
  sunrise?: string; // ISO 8601
  sunset?: string; // ISO 8601
}

export type AspectRatio = ConfiguredAspectRatio;

export interface GeminiConfig {
  model:
    | "gemini-nano-banana-3"
    | "gemini-nano-banana-2.1"
    | "gemini-3.1-flash-lite-image"
    | "gemini-3.1-flash-image"
    | "gemini-3-pro-image"
    | "gemini-2.5-flash-image";
  /** Optional — omit to let the API match the input image's aspect ratio. */
  aspectRatio?: AspectRatio;
  imageSize?: "512" | "1K" | "2K" | "4K"; // Supported by 3.1 Flash and Pro (512 is 3.1 Flash only)
  /** Explicit native output format for Nano Banana 3. */
  outputMimeType?: "image/png";
  /** Optional seed for more reproducible outputs. */
  seed?: number;
  /** Gemini 3 reasoning effort for image planning. */
  thinkingLevel?: "high";
  /** Per-image-part source processing quality. */
  inputMediaResolution?: "ultra_high";
  /** Optional caller/chain cancellation; transport timeout remains client-owned. */
  abortSignal?: AbortSignal;
}

export interface PromptConfig {
  template: string;
  extraContext?: string;
}

export interface UsageMetadata {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  totalTokenCount?: number;
}

export interface ExtendArtworkStageMetadata {
  stage: "extend-cleanup" | "extend-outpaint";
  chainId: string;
  provider: ImageProviderId;
  requestedModel: string;
  resolvedModel?: string;
  providerOrder: readonly ImageProviderId[];
  attempts: readonly ProviderAttemptRecord[];
}

/** JSON-safe story identity and the exact images used by a successful Render. */
export interface StoryRenderMetadata {
  id: string;
  date: string;
  artworkHash: string;
  sceneHour: number;
  originalHash: string;
  previousRenderId?: string;
  previousHash?: string;
}

export interface RenderMetadata {
  story?: StoryRenderMetadata;
  id: string;
  artworkSource: string;
  scenario: SerializedScenario; // JSON-safe, uses strings not Dates
  prompt: string;
  model: string;
  createdAt: string;
  outputPath: string;
  responseText?: string;
  seed?: number;

  // Observability — captured from the API response
  responseId?: string;
  modelVersion?: string;
  usageMetadata?: UsageMetadata;
  finishReason?: string;

  // Provider-neutral output provenance. Optional for legacy sidecars.
  provider?: ImageProviderId;
  resolvedModel?: string;
  mimeType?: SupportedImageMimeType;
  width?: number;
  height?: number;
  byteCount?: number;
  sha256?: string;
  providerOrder?: readonly ImageProviderId[];
  attempts?: readonly ProviderAttemptRecord[];
  /** Present only for two-stage extend-artwork outputs. */
  extendStages?: readonly ExtendArtworkStageMetadata[];
}

export interface GenerateResult {
  metadata: RenderMetadata;
  imagePath: string;
  imageBuffer: Buffer;
}

export interface PipelineConfig {
  outputDir: string;
  maxOutputs: number;
  geminiConfig: GeminiConfig;
  promptConfig: PromptConfig;
}

/**
 * Convert a runtime Scenario (with Date objects) to a JSON-safe SerializedScenario.
 */
export function serializeScenario(scenario: Scenario): SerializedScenario {
  return {
    ...scenario,
    timestampLocal: scenario.timestampLocal.toISOString(),
    sunrise: scenario.sunrise?.toISOString(),
    sunset: scenario.sunset?.toISOString(),
  };
}
