import type { ProductDeal, VoucherDeal } from "@/types/deal";
import type { ParsedVoucher } from "@/lib/format";

function getMerchantBucket(p: ProductDeal): "cellphones" | "concung" | "tiki" | "other" {
  const m = `${p.merchant} ${p.domain}`.toLowerCase();
  if (m.includes("cellphones") || m.includes("hoangha") || m.includes("shopdunk")) {
    return "cellphones";
  }
  if (m.includes("concung")) return "concung";
  if (m.includes("tiki")) return "tiki";
  return "other";
}

function isUsedCondition(name: string): boolean {
  const lower = name.toLowerCase();
  return (
    lower.includes(" - cũ") ||
    lower.includes("cũ đẹp") ||
    lower.includes("xước cấn") ||
    lower.includes("đã kích hoạt") ||
    lower.includes("hàng trưng bày")
  );
}

/**
 * Compute a balanced Deal Value Score inspired by Slickdeals / DealNews:
 * - Rewards deep discount % (stronger boost for >= 30%)
 * - Rewards real VND savings logarithmically (avoids tiny-savings ties)
 * - Rewards impulse-friendly price range (100K - 1.5M VND)
 * - Moderates used/scratched items so brand-new official deals lead trust-first feeds
 */
export function scoreProductDeal(p: ProductDeal): number {
  const savings = Math.max(0, p.price - p.sale_price);
  let score = p.discount_pct * 2.2;

  if (p.discount_pct >= 30) score += 18;
  if (p.discount_pct >= 45) score += 12;

  // Logarithmic savings bonus: 300k saved ≈ +27pts, 1tr saved ≈ +30pts
  if (savings > 0) {
    score += Math.min(35, Math.log10(savings / 1000 + 1) * 11);
  }

  // Impulse-buying sweet spot (great for casual browsers)
  if (p.sale_price >= 100_000 && p.sale_price <= 1_500_000) {
    score += 14;
  } else if (p.sale_price > 5_000_000) {
    score -= 10;
  }

  // Trust-first penalty for used/scratched items on default homepage feed
  if (isUsedCondition(p.name)) {
    score -= 28;
  }

  return Math.round(score * 100) / 100;
}

/**
 * Rank products for "Đề xuất hôm nay" using:
 * 1) Deal Value Score descending inside each merchant bucket
 * 2) Round-robin diversity interleaving so Row 1 always mixes Tech + Mom & Baby + Tiki
 */
export function rankProductsDiversified(products: ProductDeal[]): ProductDeal[] {
  const buckets = new Map<string, ProductDeal[]>();
  for (const p of products) {
    const key = getMerchantBucket(p);
    const arr = buckets.get(key) || [];
    arr.push(p);
    buckets.set(key, arr);
  }

  // Sort each bucket by Deal Value Score descending
  const sortedBuckets = Array.from(buckets.values())
    .map((arr) => [...arr].sort((a, b) => scoreProductDeal(b) - scoreProductDeal(a)))
    // Order buckets so the highest-scoring deal starts first
    .sort((a, b) => scoreProductDeal(b[0]) - scoreProductDeal(a[0]));

  const result: ProductDeal[] = [];
  let round = 0;
  let added = true;
  while (added) {
    added = false;
    for (const bucket of sortedBuckets) {
      if (round < bucket.length) {
        result.push(bucket[round]);
        added = true;
      }
    }
    round++;
  }
  return result;
}

/**
 * Pick the single best Hero Featured Deal:
 * Prefer highest Deal Value Score (brand-new, deep %, strong real VND savings).
 */
export function pickFeaturedProduct(products: ProductDeal[]): ProductDeal | undefined {
  if (!products.length) return undefined;
  return [...products].sort((a, b) => scoreProductDeal(b) - scoreProductDeal(a))[0];
}

/**
 * Score vouchers for "Đề xuất hôm nay":
 * - Official/Mall & big % already contribute to meta.score
 * - Bonus for having a real copyable coupon_code
 */
export function scoreVoucherEntry(voucher: VoucherDeal, meta: ParsedVoucher): number {
  let score = meta.score;
  if (voucher.coupon_code && voucher.coupon_code.trim().length > 0) {
    score += 45_000;
  }
  return score;
}
