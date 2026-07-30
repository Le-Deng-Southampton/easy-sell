import { spawn } from "node:child_process";
import { access, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { runComplianceCheck } from "@content-growth/compliance";
import { LocalStorageAdapter } from "@content-growth/storage";
import type { ProductMediaRecord, VideoRenderQualityCheck, VideoRenderResult } from "@content-growth/types";
import { getProduct } from "@/features/products/product-repository";
import { getScriptProductionAssets } from "@/features/scripts/script-assets-repository";
import { getVideoScript, listVideoScripts } from "@/features/scripts/script-repository";
import {
  listVideoTasks,
  recordCompletedLocalVideoTask
} from "@/features/video-tasks/video-task-repository";
import {
  AIGC_DISPLAY_LABEL,
  arrangeMediaForCreative,
  buildAigcMetadata,
  buildOutputChecks,
  buildPreRenderChecks,
  buildRenderableProductMedia,
  distributeClipDurations,
  hasValidAigcMetadata,
  normalizeSubtitleTimeline,
  selectAuthorizedUserMedia,
  type SubtitleTimelineItem,
  VIDEO_RENDER_DURATION_SECONDS,
  VideoRenderInputError
} from "./video-render-policy";
import { synthesizeWindowsSpeechTrack } from "./windows-speech-provider";

type AudioMode = VideoRenderResult["audioMode"];

export async function renderProductVideo(input: {
  scriptId?: unknown;
  mediaIds?: unknown;
  approvalConfirmed?: unknown;
}): Promise<VideoRenderResult> {
  const scriptId = typeof input.scriptId === "string" ? input.scriptId.trim() : "";
  if (!scriptId) throw new VideoRenderInputError("请选择一个 30 秒脚本。");
  if (input.approvalConfirmed !== true) {
    throw new VideoRenderInputError("生成前请确认脚本和素材均可用于当前成片。");
  }

  const script = (await getVideoScript(scriptId)).script;
  if (script.durationSeconds !== VIDEO_RENDER_DURATION_SECONDS) {
    throw new VideoRenderInputError("当前成片只支持 30 秒脚本。");
  }
  const product = (await getProduct(script.productId)).product;
  const selectedMedia = arrangeMediaForCreative(
    selectAuthorizedUserMedia(buildRenderableProductMedia(product), input.mediaIds),
    script.id
  );
  const assets = (await getScriptProductionAssets(script.id)).assets;
  const subtitles = normalizeSubtitleTimeline(script, assets?.subtitles ?? []);
  const hasHighRiskText = runComplianceCheck(script.scriptText).some((finding) => finding.severity === "high");
  const preChecks = buildPreRenderChecks({ media: selectedMedia, hasHighRiskText, subtitles });
  assertChecksPassed(preChecks);

  const tempRoot = path.join(os.tmpdir(), `content-growth-render-${randomUUID()}`);
  await mkdir(tempRoot, { recursive: true });
  let storedUrl = "";
  let audioMode: AudioMode = "silent";
  try {
    const storage = new LocalStorageAdapter();
    const recentVideoPaths = await resolveRecentProductVideoPaths(storage, product.id);
    const mediaPaths = selectedMedia.map((item) => resolveStoredMediaPath(storage, item));
    await Promise.all(mediaPaths.map((filePath) => access(filePath)));
    const ffmpegPath = await resolveToolPath("ffmpeg");
    const ffprobePath = await resolveToolPath("ffprobe");

    const subtitlePath = path.join(tempRoot, "captions.srt");
    await writeFile(subtitlePath, buildSrt(subtitles), "utf8");
    const aigcLabelPath = path.join(tempRoot, "aigc-label.srt");
    await writeFile(aigcLabelPath, buildAigcLabelSrt(), "utf8");
    const voicePath = path.join(tempRoot, "voice.wav");
    const hasWindowsVoice = await synthesizeWindowsSpeechTrack({
      subtitles,
      tempRoot,
      outputPath: voicePath,
      ffmpegPath,
      ffprobePath
    });
    audioMode = hasWindowsVoice ? "windows_sapi" : "silent";

    const outputPath = path.join(tempRoot, "video.mp4");
    const produceId = randomUUID();
    const durations = distributeClipDurations(selectedMedia.length, script.id);
    await runFfmpeg({
      ffmpegPath,
      media: selectedMedia,
      mediaPaths,
      durations,
      subtitlePath,
      aigcLabelPath,
      aigcMetadata: buildAigcMetadata(produceId),
      voicePath: hasWindowsVoice ? voicePath : null,
      outputPath
    });

    const [probe, visual, maxVisualSimilarity] = await Promise.all([
      probeVideo(ffprobePath, outputPath),
      analyzeVisualQuality(ffmpegPath, outputPath),
      compareRecentVideos(ffmpegPath, outputPath, recentVideoPaths)
    ]);
    const allowedFreezeSeconds = selectedMedia.reduce(
      (maximum, media, index) => media.mediaType === "image" ? Math.max(maximum, durations[index] + 0.5) : maximum,
      2
    );
    const outputChecks = buildOutputChecks({
      ...probe,
      ...visual,
      allowedFreezeSeconds,
      maxVisualSimilarity
    });
    const checks = [...preChecks, ...outputChecks];
    assertChecksPassed(checks);

    const outputBuffer = await readFile(outputPath);
    const storageKey = `video-renders/${script.productId}/${script.id}/${produceId}-30s.mp4`;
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
  if (!media.fileUrl.startsWith("/uploads/")) {
    throw new VideoRenderInputError("当前成片只支持已上传到本项目的商品素材。");
  }
  return storage.resolveKeyPath(media.fileUrl.slice("/uploads/".length));
}

async function resolveRecentProductVideoPaths(
  storage: LocalStorageAdapter,
  productId: string
): Promise<string[]> {
  const [scriptsResult, tasksResult] = await Promise.all([
    listVideoScripts(productId),
    listVideoTasks()
  ]);
  const scriptIds = new Set(scriptsResult.scripts.map((item) => item.id));
  const candidates = tasksResult.tasks
    .filter((task) =>
      task.provider === "local-ffmpeg"
      && task.status === "succeeded"
      && Boolean(task.scriptId && scriptIds.has(task.scriptId))
      && task.outputUrl?.startsWith("/uploads/")
    )
    .slice(0, 5);
  const paths: string[] = [];
  for (const task of candidates) {
    if (!task.outputUrl) continue;
    const filePath = storage.resolveKeyPath(task.outputUrl.slice("/uploads/".length));
    try {
      await access(filePath);
      paths.push(filePath);
    } catch {
      // A removed historical file cannot be used as a visual reference.
    }
  }
  return paths;
}

async function runFfmpeg(input: {
  ffmpegPath: string;
  media: ProductMediaRecord[];
  mediaPaths: string[];
  durations: number[];
  subtitlePath: string;
  aigcLabelPath: string;
  aigcMetadata: string;
  voicePath: string | null;
  outputPath: string;
}): Promise<void> {
  const args = ["-hide_banner", "-loglevel", "error", "-y"];
  input.media.forEach((media, index) => {
    if (media.mediaType === "image") {
      args.push("-loop", "1", "-t", String(input.durations[index]), "-i", input.mediaPaths[index]);
    } else {
      args.push("-stream_loop", "-1", "-t", String(input.durations[index]), "-i", input.mediaPaths[index]);
    }
  });
  const audioIndex = input.media.length;
  if (input.voicePath) args.push("-i", input.voicePath);
  else args.push("-f", "lavfi", "-t", String(VIDEO_RENDER_DURATION_SECONDS), "-i", "anullsrc=r=44100:cl=stereo");

  const filters = input.media.map((_, index) => {
    const fadeOutStart = Math.max(0, input.durations[index] - 0.2).toFixed(3);
    return `[${index}:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1,fps=30,trim=duration=${input.durations[index]},fade=t=in:st=0:d=0.2,fade=t=out:st=${fadeOutStart}:d=0.2,setpts=PTS-STARTPTS[v${index}]`;
  });
  const concatInputs = input.media.map((_, index) => `[v${index}]`).join("");
  filters.push(
    `${concatInputs}concat=n=${input.media.length}:v=1:a=0[base]`,
    `[base]subtitles=filename='${escapeFfmpegFilterPath(input.subtitlePath)}':charenc=UTF-8:force_style='FontName=Microsoft YaHei,FontSize=20,Alignment=2,MarginV=210,Outline=2,Shadow=0'[captioned]`,
    `[captioned]subtitles=filename='${escapeFfmpegFilterPath(input.aigcLabelPath)}':charenc=UTF-8:force_style='FontName=Microsoft YaHei,FontSize=13,Alignment=9,MarginV=32,MarginR=32,Outline=1,BorderStyle=3,BackColour=&H70000000'[video]`
  );
  args.push(
    "-filter_complex", filters.join(";"),
    "-map", "[video]",
    "-map", `${audioIndex}:a`,
    "-af", `apad,atrim=0:${VIDEO_RENDER_DURATION_SECONDS}`,
    "-c:v", "libx264",
    "-preset", "veryfast",
    "-crf", "22",
    "-pix_fmt", "yuv420p",
    "-c:a", "aac",
    "-b:a", "128k",
    "-metadata", `AIGC=${input.aigcMetadata}`,
    "-movflags", "+faststart+use_metadata_tags",
    "-t", String(VIDEO_RENDER_DURATION_SECONDS),
    input.outputPath
  );
  await runProcess(input.ffmpegPath, args, 180_000);
}

function buildSrt(lines: SubtitleTimelineItem[]): string {
  return lines.map((line, index) =>
    `${index + 1}\n${formatSrtTime(line.start)} --> ${formatSrtTime(line.end)}\n${line.text.replace(/\r?\n/g, " ")}\n`
  ).join("\n");
}

function buildAigcLabelSrt(): string {
  return `1\n00:00:00,000 --> 00:00:03,000\n${AIGC_DISPLAY_LABEL}\n`;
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

async function probeVideo(ffprobePath: string, filePath: string): Promise<{
  durationSeconds: number;
  width: number;
  height: number;
  hasAudio: boolean;
  videoCodec: string;
  audioCodec: string;
  hasAigcMetadata: boolean;
}> {
  const output = await runProcess(ffprobePath, [
    "-v", "error",
    "-show_entries", "stream=index,codec_type,codec_name,width,height:format=duration:format_tags",
    "-of", "json",
    filePath
  ], 30_000);
  const parsed = JSON.parse(output.stdout) as {
    streams?: Array<{ codec_type?: string; codec_name?: string; width?: number; height?: number }>;
    format?: { duration?: string; tags?: Record<string, string> };
  };
  const video = parsed.streams?.find((stream) => stream.codec_type === "video");
  const audio = parsed.streams?.find((stream) => stream.codec_type === "audio");
  const aigcMetadata = Object.entries(parsed.format?.tags ?? {})
    .find(([key]) => key.toUpperCase().includes("AIGC"))?.[1];
  return {
    durationSeconds: Number(parsed.format?.duration ?? 0),
    width: Number(video?.width ?? 0),
    height: Number(video?.height ?? 0),
    hasAudio: Boolean(audio),
    videoCodec: video?.codec_name ?? "",
    audioCodec: audio?.codec_name ?? "",
    hasAigcMetadata: hasValidAigcMetadata(aigcMetadata)
  };
}

async function analyzeVisualQuality(ffmpegPath: string, filePath: string): Promise<{
  blackDurationSeconds: number;
  freezeDurationSeconds: number;
}> {
  const outputTarget = process.platform === "win32" ? "NUL" : "/dev/null";
  const result = await runProcess(ffmpegPath, [
    "-hide_banner", "-i", filePath,
    "-vf", "blackdetect=d=0.5:pix_th=0.1,freezedetect=n=-50dB:d=1.5",
    "-an", "-f", "null", outputTarget
  ], 120_000);
  const blackDurations = [...result.stderr.matchAll(/black_duration:([0-9.]+)/g)].map((match) => Number(match[1]));
  const freezeDurations = [...result.stderr.matchAll(/freeze_duration: ([0-9.]+)/g)].map((match) => Number(match[1]));
  return {
    blackDurationSeconds: Math.max(0, ...blackDurations),
    freezeDurationSeconds: Math.max(0, ...freezeDurations)
  };
}

async function compareRecentVideos(
  ffmpegPath: string,
  candidatePath: string,
  recentPaths: string[]
): Promise<number | null> {
  if (recentPaths.length === 0) return null;
  const scores = await Promise.all(recentPaths.map(async (referencePath) => {
    try {
      const result = await runProcess(ffmpegPath, [
        "-hide_banner",
        "-i", candidatePath,
        "-i", referencePath,
        "-lavfi",
        "[0:v]fps=1,scale=270:480,setpts=PTS-STARTPTS[candidate];[1:v]fps=1,scale=270:480,setpts=PTS-STARTPTS[reference];[candidate][reference]ssim",
        "-an",
        "-f", "null",
        process.platform === "win32" ? "NUL" : "/dev/null"
      ], 120_000);
      const matches = [...result.stderr.matchAll(/All:([0-9.]+)/g)];
      return matches.length > 0 ? Number(matches.at(-1)?.[1]) : null;
    } catch {
      return null;
    }
  }));
  if (scores.some((score) => score === null)) {
    throw new VideoRenderInputError("历史成片相似度检查未完整执行，已阻止导出，请检查历史文件后重试。");
  }
  const validScores = scores.filter((score): score is number => score !== null && Number.isFinite(score));
  if (validScores.length === 0) {
    throw new VideoRenderInputError("历史成片相似度检查没有返回有效结果，已阻止导出。");
  }
  return Math.max(...validScores);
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
      // Continue to PATH.
    }
  }
  return tool;
}

function runProcess(command: string, args: string[], timeoutMs: number): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { windowsHide: true });
    let stdout = "";
    let stderr = "";
    const timeout = setTimeout(() => {
      child.kill();
      reject(new Error("视频处理超时，请减少素材数量后重试。"));
    }, timeoutMs);
    child.stdout.on("data", (chunk) => { stdout += chunk.toString(); });
    child.stderr.on("data", (chunk) => { stderr += chunk.toString(); });
    child.on("error", (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timeout);
      if (code === 0) resolve({ stdout, stderr });
      else reject(new Error(`视频处理失败：${stderr.trim().slice(-1200) || `退出码 ${code}`}`));
    });
  });
}

function assertChecksPassed(checks: VideoRenderQualityCheck[]): void {
  const failed = checks.filter((check) => !check.passed);
  if (failed.length > 0) throw new VideoRenderInputError(failed.map((check) => check.detail).join(" "));
}
