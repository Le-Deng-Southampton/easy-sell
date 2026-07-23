import { NextResponse } from "next/server";
import { createAiProvider } from "@content-growth/ai";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const provider = createAiProvider();
  const result = await provider.generate({
    type: body.type ?? "product_analysis",
    promptName: body.promptName ?? "product-analysis",
    promptVersion: "0.1.0",
    systemPrompt: typeof body.systemPrompt === "string" ? body.systemPrompt : undefined,
    input: body.input ?? { productName: "茶树控油净痘精华液" }
  });

  return NextResponse.json({
    generationRun: {
      promptName: body.promptName ?? "product-analysis",
      promptVersion: "0.1.0",
      model: result.model,
      status: "succeeded",
      outputJson: result.output
    }
  });
}
