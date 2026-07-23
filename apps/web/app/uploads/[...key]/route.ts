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
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  md: "text/markdown; charset=utf-8"
};

export async function GET(request: Request, context: UploadRouteContext) {
  const { key } = await context.params;
  const storageKey = key.join("/");
  const storage = createStorageAdapter();

  if (!storage.read) {
    return NextResponse.json({ error: "当前存储不支持本地读取" }, { status: 404 });
  }

  try {
    const buffer = await storage.read(storageKey);
    const range = readByteRange(request.headers.get("range"), buffer.byteLength);
    const selected = range ? buffer.subarray(range.start, range.end + 1) : buffer;
    return new NextResponse(new Uint8Array(selected), {
      status: range ? 206 : 200,
      headers: {
        "Content-Type": contentTypeForKey(storageKey),
        "Content-Length": String(selected.byteLength),
        "Accept-Ranges": "bytes",
        ...(range ? { "Content-Range": `bytes ${range.start}-${range.end}/${buffer.byteLength}` } : {}),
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

function readByteRange(rangeHeader: string | null, size: number): { start: number; end: number } | null {
  if (!rangeHeader || !rangeHeader.startsWith("bytes=") || size <= 0) {
    return null;
  }
  const [startText, endText] = rangeHeader.slice("bytes=".length).split("-", 2);
  const start = Number(startText);
  const requestedEnd = endText ? Number(endText) : size - 1;
  if (!Number.isInteger(start) || !Number.isInteger(requestedEnd) || start < 0 || start >= size || requestedEnd < start) {
    return null;
  }
  return { start, end: Math.min(requestedEnd, size - 1) };
}
