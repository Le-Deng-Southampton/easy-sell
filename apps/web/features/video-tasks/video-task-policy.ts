import type { JobStatus, VideoTaskKind, VideoTaskRecord } from "@content-growth/types";

export interface NormalizedVideoTaskInput {
  type: VideoTaskKind;
  scriptId: string | null;
  packageId: string | null;
  provider: string;
  avatarId: string | null;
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
  createdAt: Date;
}

const DEFAULT_PROVIDER = "mock-video-provider";

export function normalizeVideoTaskInput(input: {
  type?: unknown;
  scriptId?: unknown;
  packageId?: unknown;
  provider?: unknown;
  avatarId?: unknown;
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
  return {
    type,
    scriptId: scriptId || null,
    packageId: packageId || null,
    provider: readString(input.provider) || DEFAULT_PROVIDER,
    avatarId: readString(input.avatarId) || null
  };
}

export function buildVideoTaskRecord(input: BuildVideoTaskRecordInput): VideoTaskRecord {
  return {
    id: input.id,
    type: input.type,
    scriptId: input.scriptId,
    packageId: input.packageId,
    provider: input.provider,
    status: input.status,
    outputUrl: input.outputUrl,
    error: input.error,
    createdAt: input.createdAt.toISOString()
  };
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
