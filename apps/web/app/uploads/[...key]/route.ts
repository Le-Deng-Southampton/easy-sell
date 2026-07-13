import { NextResponse } from "next/server";
import { createStorageAdapter } from "@content-growth/storage";

export const dynamic = "force-dynamic";

type UploadRouteContext = {
  params: Promise<{ key: string[] }>;
};

const contentTypes: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  md: "text/markdown; charset=utf-8"
};

export async function GET(_request: Request, context: UploadRouteContext) {
  const { key } = await context.params;
  const storageKey = key.join("/");
  const storage = createStorageAdapter();

  if (!storage.read) {
    return NextResponse.json({ error: "当前存储不支持本地读取" }, { status: 404 });
  }

  try {
    const buffer = await storage.read(storageKey);
    const body = new Uint8Array(buffer);
    return new NextResponse(body, {
      headers: {
        "Content-Type": contentTypeForKey(storageKey),
        "Cache-Control": "public, max-age=31536000, immutable"
      }
    });
  } catch {
    return NextResponse.json({ error: "文件不存在" }, { status: 404 });
  }
}

function contentTypeForKey(key: string): string {
  const extension = key.split(".").pop()?.toLowerCase() ?? "";
  return contentTypes[extension] ?? "application/octet-stream";
}
