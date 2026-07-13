import { createVideoProvider } from "@content-growth/video";

export async function processVideoProvider(data: Record<string, unknown>) {
  const provider = createVideoProvider();
  return provider.submit({
    type: String(data.type ?? "video_generation") as never,
    input: (data.input ?? {}) as Record<string, unknown>
  });
}
