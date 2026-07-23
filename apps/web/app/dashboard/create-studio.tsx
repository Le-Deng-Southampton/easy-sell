"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { ProductDetail } from "@content-growth/types";
import {
  BagSimple,
  CaretDown,
  Clock,
  MagicWand,
  Paperclip,
  TiktokLogo
} from "@phosphor-icons/react";
import { InlineReferenceImport } from "./inline-reference-import";

export function CreateStudio({ products }: { products: ProductDetail[] }) {
  const [selectedProductId, setSelectedProductId] = useState(products[0]?.id ?? "");
  const [chooserOpen, setChooserOpen] = useState(false);
  const selectedProduct = useMemo(
    () => products.find((product) => product.id === selectedProductId) ?? products[0],
    [products, selectedProductId]
  );

  if (!selectedProduct) {
    return (
      <section className="mx-auto flex min-h-[72vh] max-w-3xl flex-col items-center justify-center text-center">
        <span className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-300">
          <BagSimple aria-hidden size={30} />
        </span>
        <h1 className="text-3xl font-bold text-white">先添加一件商品</h1>
        <p className="mt-3 max-w-md text-sm leading-7 text-slate-500">填写商品名称、目标人群和核心卖点后，就可以开始生成获客内容。</p>
        <Link className="mt-8 rounded-xl bg-violet-500 px-6 py-3 text-sm font-semibold text-white transition hover:bg-violet-400" href="/products">
          添加商品
        </Link>
      </section>
    );
  }

  const primaryImage = selectedProduct.images.find((image) => image.isPrimary) ?? selectedProduct.images[0];
  const imageUrl = primaryImage?.fileUrl ?? "/images/tea-tree-serum.png";
  const sellingPointSummary =
    selectedProduct.sellingPoints
      .slice(0, 3)
      .map((item) => item.title)
      .join(" · ") || selectedProduct.category || "待补充商品卖点";
  const generationHref = `/scripts?productId=${encodeURIComponent(selectedProduct.id)}&duration=30`;

  return (
    <section className="mx-auto max-w-[1120px] pb-16 pt-2 lg:pt-8">
      <header className="text-center">
        <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-[46px] lg:leading-[1.14]">
          今天想为哪件商品获客？
        </h1>
        <p className="mt-4 text-sm text-slate-500 sm:text-base">选一件商品，参考一条好视频，几分钟生成可以直接拍摄的抖音内容</p>
      </header>

      <div className="relative mt-12 rounded-[28px] border border-violet-500/70 bg-[#0c0f16]/55 px-5 py-8 shadow-[0_24px_70px_rgba(0,0,0,0.16)] sm:px-8 lg:mt-16 lg:px-12 lg:py-12">
        <h2 className="max-w-[900px] text-2xl font-bold leading-[1.45] tracking-tight text-white sm:text-[28px] lg:text-[31px]">
          为
          <button
            aria-expanded={chooserOpen}
            className="group mx-1 inline-flex items-center gap-1 rounded-lg px-1 text-violet-400 transition hover:bg-violet-400/10 hover:text-violet-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
            onClick={() => setChooserOpen((open) => !open)}
            type="button"
          >
            {selectedProduct.name}
            <CaretDown aria-hidden className={`transition ${chooserOpen ? "rotate-180" : ""}`} size={19} />
          </button>
          生成一套 <span className="text-violet-400">30 秒抖音获客内容</span>
        </h2>
        <p className="mt-3 text-xs text-slate-600">点击商品名称可以更换商品</p>

        {chooserOpen ? (
          <div className="absolute left-5 top-[96px] z-20 w-[min(420px,calc(100%-40px))] overflow-hidden rounded-2xl border border-white/10 bg-[#171a24] p-2 shadow-2xl shadow-black/50 sm:left-8 lg:left-12 lg:top-[112px]">
            {products.map((product) => (
              <button
                key={product.id}
                className={`flex w-full items-center justify-between rounded-xl px-4 py-3 text-left text-sm transition ${
                  product.id === selectedProduct.id ? "bg-violet-500/15 text-violet-200" : "text-slate-300 hover:bg-white/[0.05]"
                }`}
                onClick={() => {
                  setSelectedProductId(product.id);
                  setChooserOpen(false);
                }}
                type="button"
              >
                <span className="truncate">{product.name}</span>
                <span className="ml-4 shrink-0 text-xs text-slate-600">{product.category}</span>
              </button>
            ))}
          </div>
        ) : null}

        <div className="mt-9 flex flex-col gap-5 text-sm text-slate-400 sm:flex-row sm:flex-wrap sm:items-center">
          <span className="inline-flex w-fit items-center gap-2 rounded-xl border border-white/10 px-4 py-2.5">
            <Paperclip aria-hidden size={19} />
            参考视频 <span className="text-xs text-slate-600">可选</span>
          </span>
          <span aria-hidden className="hidden h-5 w-px bg-white/10 sm:block" />
          <span className="inline-flex items-center gap-2.5">
            <Clock aria-hidden size={20} />
            时长 <strong className="font-medium text-slate-200">30 秒</strong>
          </span>
          <span aria-hidden className="hidden h-5 w-px bg-white/10 sm:block" />
          <span className="inline-flex items-center gap-2.5">
            <TiktokLogo aria-hidden className="text-white" size={20} weight="fill" />
            输出 <strong className="font-medium text-slate-200">抖音短视频</strong>
          </span>
        </div>
      </div>

      <div className="mt-14 grid gap-7 lg:grid-cols-[1.6fr_0.55fr_0.7fr_0.9fr] lg:items-center lg:gap-0">
        <div className="flex min-w-0 items-center gap-6 lg:pr-10">
          <img
            alt={`${selectedProduct.name}商品图`}
            className="h-32 w-32 shrink-0 rounded-2xl object-cover"
            src={imageUrl}
          />
          <div className="min-w-0">
            <p className="text-sm text-slate-500">商品</p>
            <h2 className="mt-3 truncate text-xl font-semibold text-white">{selectedProduct.name}</h2>
            <p className="mt-2 line-clamp-2 text-sm leading-6 text-slate-500">{sellingPointSummary}</p>
          </div>
        </div>
        <SummaryItem icon={<Clock aria-hidden size={22} />} label="时长" value="30 秒" />
        <SummaryItem icon={<Paperclip aria-hidden size={22} />} label="参考视频" value="可选" />
        <SummaryItem icon={<TiktokLogo aria-hidden size={22} weight="fill" />} label="输出目标" value="抖音短视频" />
      </div>

      <InlineReferenceImport productId={selectedProduct.id} productName={selectedProduct.name} />

      <div className="mt-10 flex flex-col items-center">
        <Link
          className="inline-flex min-h-20 w-full max-w-[410px] items-center justify-center gap-3 rounded-full bg-gradient-to-r from-violet-600 to-violet-500 px-8 text-xl font-bold text-white shadow-[0_18px_46px_rgba(124,58,237,0.24)] transition hover:-translate-y-0.5 hover:from-violet-500 hover:to-violet-400 hover:shadow-[0_22px_56px_rgba(124,58,237,0.3)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300 focus-visible:ring-offset-4 focus-visible:ring-offset-[#090b10]"
          href={generationHref}
        >
          <MagicWand aria-hidden size={24} weight="fill" />
          生成 30 秒获客内容
        </Link>
        <p className="mt-3 text-sm text-slate-600">预计 2–3 分钟 · 生成后可以继续修改</p>
      </div>
    </section>
  );
}

function SummaryItem({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="border-white/10 lg:border-l lg:px-8">
      <div className="flex items-center gap-2 text-sm text-slate-500">
        {icon}
        {label}
      </div>
      <div className="mt-3 text-lg font-medium text-slate-200">{value}</div>
    </div>
  );
}
