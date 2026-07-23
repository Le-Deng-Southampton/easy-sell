export interface VideoProviderJob {
  type: "video_generation" | "digital_human_generation" | "auto_editing";
  input: Record<string, unknown>;
}

export interface VideoProviderResult {
  provider: string;
  status: "queued" | "running" | "succeeded" | "failed";
  outputUrl?: string;
  errorMessage?: string;
}

export interface VideoProvider {
  name: string;
  submit(job: VideoProviderJob): Promise<VideoProviderResult>;
}

export const videoProviderCatalog = [
  {
    id: "mock-video-provider",
    label: "Mock Video Provider",
    description: "用于验证任务规格、额度与队列链路，不产生真实视频。"
  }
] as const;

export class MockVideoProvider implements VideoProvider {
  name = "mock-video-provider";

  async submit(job: VideoProviderJob): Promise<VideoProviderResult> {
    return {
      provider: this.name,
      status: "queued",
      outputUrl: undefined,
      errorMessage: undefined
    };
  }
}

export function createVideoProvider(name = "mock-video-provider") {
  if (name !== "mock-video-provider") {
    throw new Error(`Unsupported video provider: ${name}`);
  }
  return new MockVideoProvider();
}
