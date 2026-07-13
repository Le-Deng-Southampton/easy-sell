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

export function createVideoProvider() {
  return new MockVideoProvider();
}
