import type { VoucherDeal } from "@/types/deal";

export function formatVnd(amount: number): string {
  return new Intl.NumberFormat("vi-VN").format(amount) + "đ";
}

export function cleanVoucherTitle(title: string): string {
  const m = title.match(/^\[[^\]]+\]\s*[-:–]?\s*(.+)$/);
  return m ? m[1].trim() : title.trim();
}

export function voucherSlug(v: VoucherDeal): string {
  const raw = (v.coupon_code || v.id).toLowerCase();
  return raw.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "deal";
}

export function shortDate(raw: string | null): string {
  if (!raw || raw.length < 10) return "Sắp hết";
  const [y, m, d] = raw.slice(0, 10).split("-");
  return d && m ? `${d}/${m}/${y}` : raw;
}

export interface ParsedVoucher {
  badge: string;
  discountPct: number | null;
  maxCap: string | null;
  minOrder: string | null;
  isOfficial: boolean;
  isPercent: boolean;
  score: number;
}

export function parseVoucher(v: VoucherDeal): ParsedVoucher {
  const lower = v.title.toLowerCase();
  const isOfficial =
    lower.includes("official") ||
    lower.includes("mall") ||
    v.shop_name.toLowerCase().includes("official");

  let badge = "DEAL HOT";
  let discountPct: number | null = null;
  let isPercent = false;
  let score = 10;

  const pctMatch = lower.match(/(\d{1,2})\s*%/);
  if (pctMatch) {
    const pct = Number(pctMatch[1]);
    if (pct > 0) {
      badge = `-${pct}%`;
      discountPct = pct;
      isPercent = true;
      score = pct * 15000;
    }
  } else {
    const amtMatch = lower.match(/giảm\s+([\d.,]+)/);
    if (amtMatch) {
      const val = Number(amtMatch[1].replace(/[.,]/g, ""));
      if (val >= 1_000_000) {
        badge = `-${(val / 1_000_000).toFixed(1)}TR`;
        score = val;
      } else if (val >= 1_000) {
        badge = `-${Math.round(val / 1_000)}K`;
        score = val;
      }
    }
  }

  let maxCap: string | null = null;
  const capMatch = lower.match(/tối đa\s+([\d.,]+)/);
  if (capMatch) {
    const val = Number(capMatch[1].replace(/[.,]/g, ""));
    if (val >= 1_000_000) maxCap = `Tối đa ${(val / 1_000_000).toFixed(0)}TR`;
    else if (val >= 1_000) maxCap = `Tối đa ${Math.round(val / 1_000)}K`;
  }

  let minOrder: string | null = null;
  const minMatch = lower.match(/tối thiểu\s+([\d.,]+)/);
  if (minMatch) {
    const val = Number(minMatch[1].replace(/[.,]/g, ""));
    if (val === 0) minOrder = "Đơn từ 0đ";
    else if (val >= 1_000_000) minOrder = `Đơn từ ${(val / 1_000_000).toFixed(1)}TR`;
    else if (val >= 1_000) minOrder = `Đơn từ ${Math.round(val / 1_000)}K`;
  }

  if (isOfficial) score += 35000;

  return { badge, discountPct, maxCap, minOrder, isOfficial, isPercent, score };
}
