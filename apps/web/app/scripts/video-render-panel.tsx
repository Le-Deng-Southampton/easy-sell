"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CheckCircle, DownloadSimple, FilmSlate, WarningCircle } from "@phosphor-icons/react";
import type { ProductDetail, VideoRenderQualityCheck, VideoRenderResult, VideoScriptRecord } from "@content-growth/types";
import { Button } from "@content-growth/ui";
import { buildRenderableProductMedia } from "@/features/video-render/video-render-policy";

type VideoRenderResponse = Partial<VideoRenderResult> & { error?: string };

export function VideoRenderPanel({ product, script }: { product: ProductDetail; script: VideoScriptRecord }) {
  const usableMedia = useMemo(
    () => buildRenderableProductMedia(product).filter((item) => item.authorizationConfirmed && item.source === "user_upload"),
    [product]
  );
  const [open, setOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState(() => usableMedia.map((item) => item.id));
  const [approvalConfirmed, setApprovalConfirmed] = useState(false);
  const [result, setResult] = useState<VideoRenderResult | null>(null);
  const [error, setError] = useState("");
  const [isRendering, setIsRendering] = useState(false);

  async function renderVideo() {
    setIsRendering(true);
    setError("");
    setResult(null);
    try {
      const response = await fetch("/api/video-renders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scriptId: script.id,
          mediaIds: selectedIds,
          approvalConfirmed
        })
      });
      const payload = (await response.json()) as VideoRenderResponse;
      if (!response.ok || !payload.task || !payload.checks || !payload.audioMode) {
        throw new Error(payload.error ?? "成片生成失败。");
      }
      setResult(payload as VideoRenderResult);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "成片生成失败。");
    } finally {
      setIsRendering(false);
    }
  }

  if (!open) {
    return (
      <div className="mt-4">
        <Button onClick={() => setOpen(true)} disabled={script.durationSeconds !== 30}>
          <FilmSlate aria-hidden size={18} />
          生成 30 秒成片
        </Button>
        {script.durationSeconds !== 30 ? <span className="ml-3 text-xs text-slate-500">请使用 30 秒脚本</span> : null}
      </div>
    );
  }

  return (
    <section className="mt-4 rounded-2xl border border-violet-400/20 bg-[#10131b] p-4 text-slate-200">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-white">生成竖屏成片</h3>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            固定输出 30 秒、1080×1920 MP4，自动裁切、配音、同步字幕并执行导出门禁。
          </p>
        </div>
        <button className="text-xs text-slate-500 hover:text-white" onClick={() => setOpen(false)} type="button">
          收起
        </button>
      </div>

      {usableMedia.length === 0 ? (
        <div className="mt-4 rounded-xl border border-amber-400/20 bg-amber-400/5 p-4 text-sm text-amber-200">
          还没有已授权的商品素材。
          <Link className="ml-2 underline underline-offset-4" href={`/products?productId=${encodeURIComponent(product.id)}`}>
            去上传图片或实拍视频
          </Link>
        </div>
      ) : (
        <>
          <div className="mt-4 rounded-xl border border-emerald-400/15 bg-emerald-400/5 p-3 text-sm text-emerald-200">
            已自动选择 {selectedIds.length} 项已授权素材
          </div>

          <details className="mt-3 rounded-xl border border-white/10 bg-black/10 p-3">
            <summary className="cursor-pointer text-sm text-slate-400">调整使用的素材</summary>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {usableMedia.map((media) => {
                const selected = selectedIds.includes(media.id);
                return (
                  <label
                    className={`cursor-pointer overflow-hidden rounded-xl border p-2 transition ${
                      selected ? "border-violet-400 bg-violet-500/10" : "border-white/10 bg-white/[0.02]"
                    }`}
                    key={media.id}
                  >
                    {media.mediaType === "video" ? (
                      <video className="aspect-[9/16] max-h-52 w-full rounded-lg bg-black object-cover" muted preload="metadata" src={media.fileUrl} />
                    ) : (
                      <img alt={media.fileName} className="aspect-[9/16] max-h-52 w-full rounded-lg bg-black object-cover" src={media.fileUrl} />
                    )}
                    <span className="mt-2 flex items-center gap-2 text-xs text-slate-300">
                      <input
                        checked={selected}
                        onChange={() =>
                          setSelectedIds((current) =>
                            current.includes(media.id) ? current.filter((id) => id !== media.id) : [...current, media.id]
                          )
                        }
                        type="checkbox"
                      />
                      <span className="truncate">{media.fileName}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </details>

          <label className="mt-4 flex items-start gap-3 rounded-xl border border-white/10 bg-black/15 p-3 text-sm text-slate-400">
            <input
              checked={approvalConfirmed}
              className="mt-0.5"
              onChange={(event) => setApprovalConfirmed(event.target.checked)}
              type="checkbox"
            />
            <span>我已确认所选素材拥有使用授权，并已检查当前脚本可用于成片。</span>
          </label>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button onClick={renderVideo} disabled={isRendering || selectedIds.length === 0 || !approvalConfirmed}>
              {isRendering ? "正在合成，请稍候…" : "生成并检查 MP4"}
            </Button>
            <span className="text-xs text-slate-600">AI 补镜未通过质量基准，当前保持关闭。</span>
          </div>
        </>
      )}

      {error ? (
        <div className="mt-4 flex gap-2 rounded-xl border border-red-400/20 bg-red-400/5 p-3 text-sm text-red-300">
          <WarningCircle aria-hidden className="mt-0.5 shrink-0" size={18} />
          {error}
        </div>
      ) : null}

      {result ? (
        <div className="mt-5 space-y-4">
          <video className="mx-auto max-h-[620px] w-auto max-w-full rounded-2xl bg-black" controls preload="metadata" src={result.task.outputUrl ?? undefined} />
          <div className="grid gap-2 sm:grid-cols-2">
            {result.checks.map((check) => <QualityCheck check={check} key={check.id} />)}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-500">
              {result.audioMode === "openai_tts" ? "已生成中文 AI 配音" : "未配置语音密钥，本次为静音字幕版"}
            </span>
            <a
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-400"
              download
              href={result.task.outputUrl ?? undefined}
            >
              <DownloadSimple aria-hidden size={18} />
              下载 MP4
            </a>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function QualityCheck({ check }: { check: VideoRenderQualityCheck }) {
  return (
    <div className="flex gap-2 rounded-xl border border-emerald-400/15 bg-emerald-400/5 p-3">
      <CheckCircle aria-hidden className="mt-0.5 shrink-0 text-emerald-400" size={18} weight="fill" />
      <div>
        <div className="text-sm font-medium text-emerald-200">{check.label}</div>
        <div className="mt-1 text-xs leading-5 text-slate-500">{check.detail}</div>
      </div>
    </div>
  );
}
