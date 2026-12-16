"use client";

import React, { useState } from "react";
import { ArrowRight, Check, Copy, Share2 } from "lucide-react";

interface Props {
  code: string | null;
  affLink: string;
  platform: string;
  shareUrl: string;
}

export default function DealActionButtons({ code, affLink, platform, shareUrl }: Props) {
  const [copied, setCopied] = useState(false);
  const [shared, setShared] = useState(false);

  const handleCopy = () => {
    if (!code) return;
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleCopyAndGo = () => {
    if (code) {
      navigator.clipboard?.writeText(code).catch(() => {});
      setCopied(true);
    }
    setTimeout(() => {
      window.location.href = affLink;
    }, 280);
  };

  const handleShare = () => {
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setShared(true);
    setTimeout(() => setShared(false), 1800);
  };

  return (
    <div className="mt-5 space-y-3">
      {code && (
        <div className="flex items-center justify-between rounded-2xl border-2 border-dashed border-[#FF4D1C] bg-[#FFF8F5] px-4 py-3">
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400">
              Mã giảm giá
            </span>
            <code className="font-display text-xl font-extrabold text-[#FF4D1C]">{code}</code>
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-950 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-zinc-800"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? "Đã copy" : "Copy mã"}</span>
          </button>
        </div>
      )}

      <button
        type="button"
        onClick={handleCopyAndGo}
        className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#FF4D1C] py-3.5 font-display text-sm font-bold text-white shadow-md shadow-[#FF4D1C]/20 transition hover:bg-[#E53E10]"
      >
        <span>{code ? `Copy mã & Mở ${platform} ngay` : `Mở ${platform} & Săn deal ngay`}</span>
        <ArrowRight className="h-4 w-4" />
      </button>

      <button
        type="button"
        onClick={handleShare}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-zinc-200 py-2.5 text-xs font-bold text-zinc-600 transition hover:border-zinc-900 hover:text-zinc-950"
      >
        {shared ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Share2 className="h-3.5 w-3.5" />}
        <span>{shared ? "Đã copy link chia sẻ!" : "Copy link radadeal.pages.dev"}</span>
      </button>
    </div>
  );
}
