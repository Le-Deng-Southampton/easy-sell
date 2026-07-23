import { spawn } from "node:child_process";
import { access, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { runComplianceCheck } from "@content-growth/compliance";
import { LocalStorageAdapter } from "@content-growth/storage";
import type {
  ProductMediaRecord,
  SubtitleBlockRecord,
  VideoRenderQualityCheck,
  VideoRenderResult,
  VideoScriptRecord
} from "@content-growth/types";
import { getProduct } from "@/features/products/product-repository";
import { getScriptProductionAssets } from "@/features/scripts/script-assets-repository";
import { getVideoScript } from "@/features/scripts/script-repository";
import { recordCompletedLocalVideoTask } from "@/features/video-tasks/video-task-repository";
import {
  buildOutputChecks,
  buildPreRenderChecks,
  buildRenderableProductMedia,
  distributeClipDurations,
  selectAuthorizedUserMedia,
  VIDEO_RENDER_DURATION_SECONDS,
  VideoRenderInputError
} from "./video-render-policy";

type AudioMode = VideoRenderResult["audioMode"];

export async function renderProductVideo(input: {
  scriptId?: unknown;
  mediaIds?: unknown;
  approvalConfirmed?: unknown;
}): Promise<VideoRenderResult> {
  const scriptId = typeof input.scriptId === "string" ? input.scriptId.trim() : "";
  if (!scriptId) {
    throw new VideoRenderInputError("请选择一个 30 秒脚本。");
  }
  if (input.approvalConfirmed !== true) {
    throw new VideoRenderInputError("生成前请确认脚本和素材均可用于当前成片。");
  }

  const script = (await getVideoScript(scriptId)).script;
  if (script.durationSeconds !== VIDEO_RENDER_DURATION_SECONDS) {
    throw new VideoRenderInputError("当前成片只支持 30 秒脚本。");
  }
  const product = (await getProduct(script.productId)).product;
  const selectedMedia = selectAuthorizedUserMedia(buildRenderableProductMedia(product), input.mediaIds);
  const highRiskText = runComplianceCheck(script.scriptText).some((finding) => finding.severity === "high");
  const preChecks = buildPreRenderChecks({ media: selectedMedia, hasHighRiskText: highRiskText });
  assertChecksPassed(preChecks);

  const tempRoot = path.join(os.tmpdir(), `content-growth-render-${randomUUID()}`);
  await mkdir(tempRoot, { recursive: true });
  let storedUrl = "";
  let audioMode: AudioMode = "silent";
  try {
    const storage = new LocalStorageAdapter();
    const mediaPaths = selectedMedia.map((item) => resolveStoredMediaPath(storage, item));
    await Promise.all(mediaPaths.map((filePath) => access(filePath)));

    const assets = (await getScriptProductionAssets(script.id)).assets;
    const subtitlePath = path.join(tempRoot, "captions.srt");
    await writeFile(subtitlePath, buildSrt(script, assets?.subtitles ?? []), "utf8");

    const voicePath = path.join(tempRoot, "voice.mp3");
    audioMode = await generateVoiceover(script.scriptText, voicePath);
    const outputPath = path.join(tempRoot, "video.mp4");
    await runFfmpeg({
      media: selectedMedia,
      mediaPaths,
      durations: distributeClipDurations(selectedMedia.length),
      subtitlePath,
      voicePath: audioMode === "openai_tts" ? voicePath : null,
      outputPath
    });

    const probe = await probeVideo(outputPath);
    const outputChecks = buildOutputChecks(probe);
    const checks = [...preChecks, ...outputChecks];
    assertChecksPassed(checks);
    const outputBuffer = await readFile(outputPath);
    const storageKey = `video-renders/${script.productId}/${script.id}/${Date.now()}-30s.mp4`;
    storedUrl = (await storage.put(storageKey, outputBuffer)).url;
    const taskResult = await recordCompletedLocalVideoTask({ scriptId: script.id, outputUrl: storedUrl });
    return { task: taskResult.task, checks, audioMode };
  } catch (error) {
    if (storedUrl) {
      const key = storedUrl.replace(/^\/uploads\//, "");
      await new LocalStorageAdapter().delete(key).catch(() => undefined);
    }
    throw error;
  } finally {
    await rm(tempRoot, { recursive: true, force: true });
  }
}

function resolveStoredMediaPath(storage: LocalStorageAdapter, media: ProductMediaRecord): string {
  const prefix = "/uploads/";
  if (!media.fileUrl.startsWith(prefix)) {
    throw new VideoRenderInputError("当前成片只支持已上传到本项目的商品素材。");
  }
  return storage.resolveKeyPath(media.fileUrl.slice(prefix.length));
}

async function runFfmpeg(input: {
  media: ProductMediaRecord[];
  mediaPaths: string[];
  durations: number[];
  subtitlePath: string;
  voicePath: string | null;
  outputPath: string;
}): Promise<void> {
  const ffmpegPath = await resolveToolPath("ffmpeg");
  const args = ["-hide_banner", "-loglevel", "error", "-y"];
  input.media.forEach((media, index) => {
    if (media.mediaType === "image") {
      args.push("-loop", "1", "-t", String(input.durations[index]), "-i", input.mediaPaths[index]);
    } else {
      args.push("-stream_loop", "-1", "-t", String(input.durations[index]), "-i", input.mediaPaths[index]);
    }
  });
  const audioIndex = input.media.length;
  if (input.voicePath) {
    args.push("-i", input.voicePath);
  } else {
    args.push("-f", "lavfi", "-t", String(VIDEO_RENDER_DURATION_SECONDS), "-i", "anullsrc=r=44100:cl=stereo");
  }

  const filters = input.media.map(
    (_, index) => {
      const fadeOutStart = Math.max(0, input.durations[index] - 0.2).toFixed(3);
      return `[${index}:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1,fps=30,trim=duration=${input.durations[index]},fade=t=in:st=0:d=0.2,fade=t=out:st=${fadeOutStart}:d=0.2,setpts=PTS-STARTPTS[v${index}]`;
    }
  );
  const concatInputs = input.media.map((_, index) => `[v${index}]`).join("");
  const subtitleFilterPath = escapeFfmpegFilterPath(input.subtitlePath);
  filters.push(
    `${concatInputs}concat=n=${input.media.length}:v=1:a=0[base]`,
    `[base]subtitles=filename='${subtitleFilterPath}':force_style='FontName=Microsoft YaHei,FontSize=20,Alignment=2,MarginV=210,Outline=2,Shadow=0'[video]`
  );
  args.push(
    "-filter_complex",
    filters.join(";"),
    "-map",
    "[video]",
    "-map",
    `${audioIndex}:a`,
    "-af",
    `apad,atrim=0:${VIDEO_RENDER_DURATION_SECONDS}`,
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "22",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-b:a",
    "128k",
    "-movflags",
    "+faststart",
    "-t",
    String(VIDEO_RENDER_DURATION_SECONDS),
    input.outputPath
  );
  await runProcess(ffmpegPath, args, 180_000);
}

async function generateVoiceover(text: string, outputPath: string): Promise<AudioMode> {
  const apiKey = process.env.OPENAI_API_KEY?.trim() || process.env.AI_API_KEY?.trim();
  if (!apiKey) {
    return "silent";
  }
  const baseUrl = (process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1").replace(/\/+$/, "");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 90_000);
  try {
    const response = await fetch(`${baseUrl}/audio/speech`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: process.env.OPENAI_TTS_MODEL?.trim() || "gpt-4o-mini-tts",
        voice: process.env.OPENAI_TTS_VOICE?.trim() || "alloy",
        input: text.slice(0, 4096),
        response_format: "mp3"
      }),
      signal: controller.signal
    });
    if (!response.ok) {
      return "silent";
    }
    await writeFile(outputPath, Buffer.from(await response.arrayBuffer()));
    return "openai_tts";
  } catch {
    return "silent";
  } finally {
    clearTimeout(timeout);
  }
}

function buildSrt(script: VideoScriptRecord, blocks: SubtitleBlockRecord[]): string {
  const normalized = blocks
    .filter((block) => block.text.trim())
    .map((block) => ({
      text: block.text.trim(),
      start: block.startTime,
      end: block.endTime
    }));
  const fallbackTexts = [script.hook, ...script.sections.map((section) => section.voiceover), script.cta].filter(Boolean);
  const lines = normalized.length > 0 ? normalized : fallbackTexts.map((text) => ({ text, start: null, end: null }));
  const duration = VIDEO_RENDER_DURATION_SECONDS / Math.max(lines.length, 1);
  return lines
    .map((line, index) => {
      const start = line.start ?? index * duration;
      const end = line.end ?? (index + 1) * duration;
      return `${index + 1}\n${formatSrtTime(Math.max(0, start))} --> ${formatSrtTime(
        Math.min(VIDEO_RENDER_DURATION_SECONDS, Math.max(start + 0.2, end))
      )}\n${line.text.replace(/\r?\n/g, " ")}\n`;
    })
    .join("\n");
}

function formatSrtTime(seconds: number): string {
  const milliseconds = Math.round(seconds * 1000);
  const hours = Math.floor(milliseconds / 3_600_000);
  const minutes = Math.floor((milliseconds % 3_600_000) / 60_000);
  const secs = Math.floor((milliseconds % 60_000) / 1000);
  const millis = milliseconds % 1000;
  return `${pad(hours, 2)}:${pad(minutes, 2)}:${pad(secs, 2)},${pad(millis, 3)}`;
}

function pad(value: number, length: number): string {
  return String(value).padStart(length, "0");
}

function escapeFfmpegFilterPath(filePath: string): string {
  return filePath.replaceAll("\\", "/").replace(":", "\\:").replaceAll("'", "\\'");
}

async function probeVideo(filePath: string): Promise<{ durationSeconds: number; width: number; height: number }> {
  const ffprobePath = await resolveToolPath("ffprobe");
  const output = await runProcess(
    ffprobePath,
    ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration", "-of", "json", filePath],
    30_000
  );
  const parsed = JSON.parse(output) as {
    streams?: Array<{ width?: number; height?: number }>;
    format?: { duration?: string };
  };
  return {
    durationSeconds: Number(parsed.format?.duration ?? 0),
    width: Number(parsed.streams?.[0]?.width ?? 0),
    height: Number(parsed.streams?.[0]?.height ?? 0)
  };
}

async function resolveToolPath(tool: "ffmpeg" | "ffprobe"): Promise<string> {
  const executable = process.platform === "win32" ? `${tool}.exe` : tool;
  const explicit = tool === "ffmpeg" ? process.env.FFMPEG_PATH : process.env.FFPROBE_PATH;
  const candidates = [
    explicit,
    path.resolve(process.cwd(), ".tools", "ffmpeg", "bin", executable),
    path.resolve(process.cwd(), "..", "..", ".tools", "ffmpeg", "bin", executable)
  ].filter((value): value is string => Boolean(value));
  for (const candidate of candidates) {
    try {
      await access(candidate);
      return candidate;
    } catch {
      // Continue to the PATH fallback.
    }
  }
  return tool;
}

function runProcess(command: string, args: string[], timeoutMs: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { windowsHide: true });
    let stdout = "";
    let stderr = "";
    const timeout = setTimeout(() => {
      child.kill();
      reject(new Error("视频处理超时，请减少素材数量后重试。"));
    }, timeoutMs);
    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timeout);
      if (code === 0) {
        resolve(stdout);
      } else {
        reject(new Error(`视频处理失败：${stderr.trim().slice(-1200) || `退出码 ${code}`}`));
      }
    });
  });
}

function assertChecksPassed(checks: VideoRenderQualityCheck[]): void {
  const failed = checks.filter((check) => !check.passed);
  if (failed.length > 0) {
    throw new VideoRenderInputError(failed.map((check) => check.detail).join(" "));
  }
}
