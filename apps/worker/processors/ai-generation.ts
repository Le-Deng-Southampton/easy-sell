import { createAiProvider } from "@content-growth/ai";

export async function processAiGeneration(data: Record<string, unknown>) {
  const provider = createAiProvider();
  return provider.generate({
    type: String(data.type ?? "product_analysis") as never,
    promptName: String(data.promptName ?? "product-analysis"),
    promptVersion: String(data.promptVersion ?? "0.1.0"),
    systemPrompt: typeof data.systemPrompt === "string" ? data.systemPrompt : undefined,
    input: (data.input ?? {}) as Record<string, unknown>
  });
}
