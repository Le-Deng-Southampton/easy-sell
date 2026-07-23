"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { CaretDown, CheckCircle, FilmStrip, SpinnerGap } from "@phosphor-icons/react";

interface InlineReferenceImportProps {
  productId: string;
  productName: string;
}

type ImportState =
  | { kind: "idle"; message: "" }
  | { kind: "loading"; message: "正在保存…" }
  | { kind: "success"; message: string }
  | { kind: "error"; message: string };

export function InlineReferenceImport({ productId, productName }: InlineReferenceImportProps) {
  const [open, setOpen] = useState(false);
  const [sourceUrl, setSourceUrl] = useState("");
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [visibleText, setVisibleText] = useState("");
  const [authorizationConfirmed, setAuthorizationConfirmed] = useState(false);
  const [state, setState] = useState<ImportState>({ kind: "idle", message: "" });

  useEffect(() => {
    setOpen(false);
    setState({ kind: "idle", message: "" });
  }, [productId]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState({ kind: "loading", message: "正在保存…" });
    try {
      const response = await fetch("/api/capture/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId,
          sourceUrl,
          title,
          author,
          visibleText,
          likes: null,
          comments: null,
          shares: null,
          authorizationConfirmed
        })
      });
      const result = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(result.error || "保存失败，请稍后重试");
      setSourceUrl("");
      setTitle("");
      setAuthor("");
      setVisibleText("");
      setAuthorizationConfirmed(false);
      setState({ kind: "success", message: "已加入本次商品的参考内容" });
    } catch (error) {
      setState({
        kind: "error",
        message: error instanceof Error ? error.message : "保存失败，请稍后重试"
      });
    }
  }

  return (
    <section className="mt-10 overflow-hidden rounded-2xl border border-dashed border-white/15 bg-white/[0.015]">
      <button
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-4 px-5 py-5 text-left transition hover:bg-violet-500/[0.04]"
        onClick={() => setOpen((current) => !current)}
        type="button"
      >
        <span className="flex min-w-0 items-center gap-3">
          <FilmStrip aria-hidden className="shrink-0 text-slate-500" size={22} />
          <span>
            <span className="block text-sm font-medium text-slate-300">添加参考视频</span>
            <span className="mt-1 block text-xs text-slate-600">可跳过，只保存你主动填写的公开页面信息</span>
          </span>
        </span>
        <CaretDown
          aria-hidden
          className={`shrink-0 text-slate-600 transition ${open ? "rotate-180" : ""}`}
          size={18}
        />
      </button>

      {open ? (
        <form className="border-t border-white/[0.07] px-5 py-6" onSubmit={submit}>
          <p className="mb-5 text-sm leading-6 text-slate-500">
            当前关联：<span className="text-slate-300">{productName}</span>。请从抖音公开单视频页复制链接和页面可见文案。
          </p>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="抖音视频链接">
              <input
                className={inputClass}
                onChange={(event) => setSourceUrl(event.target.value)}
                placeholder="https://www.douyin.com/video/..."
                required
                type="url"
                value={sourceUrl}
              />
            </Field>
            <Field label="页面标题">
              <input
                className={inputClass}
                maxLength={300}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="复制页面上看到的标题"
                required
                value={title}
              />
            </Field>
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-[0.7fr_1.3fr]">
            <Field label="作者（选填）">
              <input
                className={inputClass}
                maxLength={120}
                onChange={(event) => setAuthor(event.target.value)}
                placeholder="页面显示的作者名"
                value={author}
              />
            </Field>
            <Field label="页面可见文案或口播">
              <textarea
                className={`${inputClass} min-h-24 resize-y`}
                maxLength={10_000}
                onChange={(event) => setVisibleText(event.target.value)}
                placeholder="粘贴你当前能看到的文案，不要粘贴网页源码、Cookie 或账号信息"
                required
                value={visibleText}
              />
            </Field>
          </div>

          <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-xl border border-white/[0.07] bg-black/10 p-4 text-xs leading-5 text-slate-500">
            <input
              checked={authorizationConfirmed}
              className="mt-0.5 h-4 w-4 accent-violet-500"
              onChange={(event) => setAuthorizationConfirmed(event.target.checked)}
              required
              type="checkbox"
            />
            <span>我确认这些内容来自当前公开页面，仅用于结构参考，且未包含 Cookie、网页源码或文件。</span>
          </label>

          <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Status state={state} />
            <button
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-violet-500 px-5 text-sm font-semibold text-white transition hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={state.kind === "loading"}
              type="submit"
            >
              {state.kind === "loading" ? <SpinnerGap aria-hidden className="animate-spin" size={17} /> : null}
              保存参考
            </button>
          </div>
        </form>
      ) : null}
    </section>
  );
}

const inputClass =
  "w-full rounded-xl border border-white/[0.09] bg-[#0b0e14] px-3.5 py-3 text-sm text-white outline-none transition placeholder:text-slate-700 focus:border-violet-400/50 focus:ring-2 focus:ring-violet-500/10";

function Field({ children, label }: { children: ReactNode; label: string }) {
  return (
    <label className="block text-xs font-medium text-slate-500">
      <span className="mb-2 block">{label}</span>
      {children}
    </label>
  );
}

function Status({ state }: { state: ImportState }) {
  if (state.kind === "idle") return <span className="text-xs text-slate-700">保存后可在参考内容中继续管理</span>;
  return (
    <span className={`inline-flex items-center gap-2 text-xs ${state.kind === "error" ? "text-rose-300" : "text-emerald-300"}`}>
      {state.kind === "success" ? <CheckCircle aria-hidden size={16} weight="fill" /> : null}
      {state.message}
    </span>
  );
}
