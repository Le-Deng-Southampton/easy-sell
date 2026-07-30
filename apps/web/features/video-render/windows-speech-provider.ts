import { spawn } from "node:child_process";
import { access, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { SubtitleTimelineItem } from "./video-render-policy";

export async function synthesizeWindowsSpeechTrack(input: {
  subtitles: SubtitleTimelineItem[];
  tempRoot: string;
  outputPath: string;
  ffmpegPath: string;
  ffprobePath: string;
}): Promise<boolean> {
  if (process.platform !== "win32") return false;
  const scriptPath = await resolveSpeechScript();
  const segmentRoot = path.join(input.tempRoot, "voice-segments");
  await mkdir(segmentRoot, { recursive: true });
  const voiceName = process.env.WINDOWS_TTS_VOICE?.trim() || "Microsoft Huihui Desktop";
  const inputs: Array<{ path: string; start: number; end: number; duration: number }> = [];

  for (let index = 0; index < input.subtitles.length; index += 1) {
    const subtitle = input.subtitles[index];
    const textPath = path.join(segmentRoot, `${index}.txt`);
    const wavPath = path.join(segmentRoot, `${index}.wav`);
    await writeFile(textPath, subtitle.text, "utf8");
    await runProcess("powershell.exe", [
      "-NoProfile",
      "-NonInteractive",
      "-ExecutionPolicy",
      "Bypass",
      "-File",
      scriptPath,
      "-TextPath",
      textPath,
      "-OutputPath",
      wavPath,
      "-VoiceName",
      voiceName
    ], 45_000);
    const duration = await probeAudioDuration(input.ffprobePath, wavPath);
    inputs.push({ path: wavPath, start: subtitle.start, end: subtitle.end, duration });
  }

  const args = ["-hide_banner", "-loglevel", "error", "-y"];
  for (const item of inputs) args.push("-i", item.path);
  const filters = inputs.map((item, index) => {
    const slotDuration = Math.max(0.2, item.end - item.start);
    const tempo = item.duration / slotDuration;
    const delayMs = Math.max(0, Math.round(item.start * 1000));
    return `[${index}:a]${buildAtempoFilter(tempo)},apad,atrim=0:${slotDuration.toFixed(3)},adelay=${delayMs}|${delayMs}[a${index}]`;
  });
  const mixInputs = inputs.map((_, index) => `[a${index}]`).join("");
  filters.push(`${mixInputs}amix=inputs=${inputs.length}:duration=longest:normalize=0,apad,atrim=0:30[voice]`);
  args.push(
    "-filter_complex",
    filters.join(";"),
    "-map",
    "[voice]",
    "-ar",
    "44100",
    "-ac",
    "2",
    "-c:a",
    "pcm_s16le",
    input.outputPath
  );
  await runProcess(input.ffmpegPath, args, 120_000);
  return true;
}

function buildAtempoFilter(rawTempo: number): string {
  const filters: string[] = [];
  let tempo = Math.max(0.125, Math.min(8, rawTempo));
  while (tempo > 2) {
    filters.push("atempo=2");
    tempo /= 2;
  }
  while (tempo < 0.5) {
    filters.push("atempo=0.5");
    tempo /= 0.5;
  }
  filters.push(`atempo=${tempo.toFixed(5)}`);
  return filters.join(",");
}

async function probeAudioDuration(ffprobePath: string, filePath: string): Promise<number> {
  const output = await runProcess(ffprobePath, [
    "-v",
    "error",
    "-show_entries",
    "format=duration",
    "-of",
    "default=noprint_wrappers=1:nokey=1",
    filePath
  ], 20_000);
  const duration = Number(output.trim());
  if (!Number.isFinite(duration) || duration <= 0) throw new Error("Windows 配音片段时长检测失败。");
  return duration;
}

async function resolveSpeechScript(): Promise<string> {
  const candidates = [
    process.env.WINDOWS_SPEECH_SCRIPT,
    path.resolve(process.cwd(), "scripts", "synthesize-windows-speech.ps1"),
    path.resolve(process.cwd(), "..", "..", "scripts", "synthesize-windows-speech.ps1")
  ].filter((value): value is string => Boolean(value));
  for (const candidate of candidates) {
    try {
      await access(candidate);
      return candidate;
    } catch {
      // Try the next workspace layout.
    }
  }
  throw new Error("找不到 Windows 配音脚本。");
}

function runProcess(command: string, args: string[], timeoutMs: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { windowsHide: true });
    let stdout = "";
    let stderr = "";
    const timeout = setTimeout(() => {
      child.kill();
      reject(new Error("Windows 配音处理超时。"));
    }, timeoutMs);
    child.stdout.on("data", (chunk) => { stdout += chunk.toString(); });
    child.stderr.on("data", (chunk) => { stderr += chunk.toString(); });
    child.on("error", (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timeout);
      if (code === 0) resolve(stdout);
      else reject(new Error(stderr.trim().slice(-1000) || `Windows 配音退出码 ${code}`));
    });
  });
}
