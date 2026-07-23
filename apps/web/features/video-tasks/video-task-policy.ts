import type {
  JobStatus,
  VideoAspectRatio,
  VideoQualityMode,
  VideoTaskConfiguration,
  VideoTaskKind,
  VideoTaskRecord
} from "@content-growth/types";

export interface NormalizedVideoTaskInput {
  type: VideoTaskKind;
  scriptId: string | null;
  packageId: string | null;
  provider: string;
  avatarId: string | null;
  configuration: VideoTaskConfiguration;
}

export interface BuildVideoTaskRecordInput {
  id: string;
  type: VideoTaskKind;
  scriptId: string | null;
  packageId: string | null;
  provider: string;
  status: JobStatus;
  outputUrl: string | null;
  error: string | null;
  configuration?: unknown;
  createdAt: Date;
}

const DEFAULT_PROVIDER = "mock-video-provider";
const DEFAULT_ASPECT_RATIO: VideoAspectRatio = "9:16";
const DEFAULT_QUALITY_MODE: VideoQualityMode = "economy";
const DEFAULT_LANGUAGE = "zh-CN";

export function normalizeVideoTaskInput(input: {
  type?: unknown;
  scriptId?: unknown;
  packageId?: unknown;
  provider?: unknown;
  avatarId?: unknown;
  aspectRatio?: unknown;
  captions?: unknown;
  language?: unknown;
  qualityMode?: unknown;
  approvalConfirmed?: unknown;
}): NormalizedVideoTaskInput {
  const type = normalizeTaskKind(input.type);
  const scriptId = readString(input.scriptId);
  const packageId = readString(input.packageId);
  if ((type === "video_generation" || type === "digital_human_generation") && !scriptId) {
    throw new Error("scriptId is required for script video tasks.");
  }
  if (type === "auto_editing" && !packageId) {
    throw new Error("packageId is required for auto editing tasks.");
  }
  if (input.approvalConfirmed !== true) {
    throw new Error("approvalConfirmed must be true before submitting a video task.");
  }
  return {
    type,
    scriptId: scriptId || null,
    packageId: packageId || null,
    provider: readString(input.provider) || DEFAULT_PROVIDER,
    avatarId: readString(input.avatarId) || null,
    configuration: {
      aspectRatio: normalizeAspectRatio(input.aspectRatio),
      captions: input.captions !== false,
      language: normalizeLanguage(input.language),
      qualityMode: normalizeQualityMode(input.qualityMode),
      approvalConfirmed: true
    }
  };
}

export function buildVideoTaskRecord(input: BuildVideoTaskRecordInput): VideoTaskRecord {
  return {
    id: input.id,
    type: input.type,
    scriptId: input.scriptId,
    packageId: input.packageId,
    provider: input.provider,
    configuration: normalizeStoredConfiguration(input.configuration),
    status: input.status,
    outputUrl: input.outputUrl,
    error: input.error,
    createdAt: input.createdAt.toISOString()
  };
}

function normalizeStoredConfiguration(value: unknown): VideoTaskConfiguration {
  const configuration = isRecord(value) ? value : {};
  return {
    aspectRatio: normalizeAspectRatio(configuration.aspectRatio, true),
    captions: configuration.captions !== false,
    language: normalizeLanguage(configuration.language, true),
    qualityMode: normalizeQualityMode(configuration.qualityMode, true),
    approvalConfirmed: configuration.approvalConfirmed === true
  };
}

function normalizeAspectRatio(value: unknown, tolerateInvalid = false): VideoAspectRatio {
  if (value === undefined || value === null || value === "") {
    return DEFAULT_ASPECT_RATIO;
  }
  if (value === "9:16" || value === "1:1" || value === "16:9") {
    return value;
  }
  if (tolerateInvalid) {
    return DEFAULT_ASPECT_RATIO;
  }
  throw new Error("aspectRatio must be one of 9:16, 1:1 or 16:9.");
}

function normalizeQualityMode(value: unknown, tolerateInvalid = false): VideoQualityMode {
  if (value === undefined || value === null || value === "") {
    return DEFAULT_QUALITY_MODE;
  }
  if (value === "economy" || value === "quality") {
    return value;
  }
  if (tolerateInvalid) {
    return DEFAULT_QUALITY_MODE;
  }
  throw new Error("qualityMode must be economy or quality.");
}

function normalizeLanguage(value: unknown, tolerateInvalid = false): string {
  const language = readString(value) || DEFAULT_LANGUAGE;
  if (language.length > 32) {
    if (tolerateInvalid) {
      return DEFAULT_LANGUAGE;
    }
    throw new Error("language must be at most 32 characters.");
  }
  return language;
}

function normalizeTaskKind(value: unknown): VideoTaskKind {
  if (value === "digital_human_generation" || value === "auto_editing") {
    return value;
  }
  return "video_generation";
}

function readString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
