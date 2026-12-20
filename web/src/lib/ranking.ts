import type { ProductDeal, VoucherDeal } from "@/types/deal";
import type { ParsedVoucher } from "@/lib/format";

/**
 * Rada Deal Ranking Engine — built from 3 battle-tested open-source algorithms:
 * 1. Reciprocal Rank Fusion (RRF, Cormack et al. — Elasticsearch / Qdrant / Hybrid Search)
 *    Fuses incomparable signals (% discount, VND savings, impulse price fit) without fragile raw-score tuning.
 * 2. Author/Merchant Diversity Decay (X / twitter/the-algorithm AuthorBasedListwiseRescoringProvider)
 *    Applies exponential repetition decay so one store never monopolizes the top row.
 * 3. Maximal Marginal Relevance (MMR-lite via token Jaccard similarity)
 *    Prevents near-duplicate SKUs (e.g. two sizes of the same baby pillow) from sitting back-to-back.
 */

const RRF_K = 12; // Tuned for curated catalogs (20–120 deals)
const MERCHANT_DECAY = 0.55;
const MERCHANT_FLOOR = 0.25;
const MMR_LAMBDA = 0.82; // Balance relevance (0.82) vs title novelty (0.18)

function getMerchantBucket(p: ProductDeal): string {
  const m = `${p.merchant} ${p.domain}`.toLowerCase();
  if (m.includes("cellphones")) return "cellphones";
  if (m.includes("hoangha")) return "hoangha";
  if (m.includes("shopdunk")) return "shopdunk";
  if (m.includes("concung")) return "concung";
  if (m.includes("tiki")) return "tiki";
  return m || "other";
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

function tokenizeTitle(name: string): Set<string> {
  return new Set(
    name
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]+/gu, " ")
      .split(/\s+/)
      .filter((t) => t.length >= 2)
  );
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const token of a) {
    if (b.has(token)) inter++;
  }
  return inter / (a.size + b.size - inter);
}

/**
 * Compute base relevance score using Reciprocal Rank Fusion (RRF) across 3 independent signals:
 * - Signal A (weight 1.4): Discount % rank (deep deals)
 * - Signal B (weight 1.1): Absolute VND savings rank (real money saved)
 * - Signal C (weight 0.9): Impulse-buy price fit rank (sweet spot 100K - 1.5M VND)
 * Plus a trust-first multiplier for brand-new vs used/scratched items.
 */
export function computeRrfScores(products: ProductDeal[]): Map<string, number> {
  const scores = new Map<string, number>();
  if (products.length === 0) return scores;

  const byDiscount = [...products].sort((a, b) => b.discount_pct - a.discount_pct);
  const bySavings = [...products].sort(
    (a, b) => b.price - b.sale_price - (a.price - a.sale_price)
  );
  const byImpulseFit = [...products].sort((a, b) => {
    const fit = (price: number) => {
      if (price >= 100_000 && price <= 1_500_000) return 3;
      if (price < 100_000) return 2;
      if (price <= 5_000_000) return 1;
      return 0;
    };
    const diff = fit(b.sale_price) - fit(a.sale_price);
    return diff !== 0 ? diff : b.discount_pct - a.discount_pct;
  });

  const addRrf = (ranked: ProductDeal[], weight: number) => {
    ranked.forEach((item, idx) => {
      const rank = idx + 1;
      scores.set(item.id, (scores.get(item.id) || 0) + weight / (RRF_K + rank));
    });
  };

  addRrf(byDiscount, 1.4);
  addRrf(bySavings, 1.1);
  addRrf(byImpulseFit, 0.9);

  // Trust-first condition adjustment for skeptical buyers
  for (const p of products) {
    if (isUsedCondition(p.name)) {
      scores.set(p.id, (scores.get(p.id) || 0) * 0.62);
    }
  }

  return scores;
}

/**
 * Re-rank products with:
 * 1) RRF base score (scale-free quality fusion)
 * 2) Twitter/X exponential Merchant Diversity Decay: mult(n) = (1 - floor) * decay^n + floor
 * 3) MMR-lite title Jaccard diversity penalty (avoids duplicate SKUs side-by-side)
 */
export function rankProductsDiversified(products: ProductDeal[]): ProductDeal[] {
  if (products.length <= 1) return products;

  const baseScores = computeRrfScores(products);
  const tokensMap = new Map<string, Set<string>>();
  for (const p of products) tokensMap.set(p.id, tokenizeTitle(p.name));

  const remaining = new Set(products);
  const selected: ProductDeal[] = [];
  const merchantCounts = new Map<string, number>();

  while (remaining.size > 0) {
    let best: ProductDeal | null = null;
    let bestScore = -Infinity;

    for (const candidate of remaining) {
      const base = baseScores.get(candidate.id) || 0;
      const bucket = getMerchantBucket(candidate);
      const seenCount = merchantCounts.get(bucket) || 0;

      // X/Twitter Author Diversity Decay formula
      const merchantMult =
        (1 - MERCHANT_FLOOR) * Math.pow(MERCHANT_DECAY, seenCount) + MERCHANT_FLOOR;
      const decayedScore = base * merchantMult;

      // MMR-lite max similarity against recently selected items (window = last 4 cards / 1 row)
      let maxSim = 0;
      const candTokens = tokensMap.get(candidate.id)!;
      const windowStart = Math.max(0, selected.length - 4);
      for (let i = windowStart; i < selected.length; i++) {
        const sim = jaccardSimilarity(candTokens, tokensMap.get(selected[i].id)!);
        if (sim > maxSim) maxSim = sim;
      }

      const finalScore = MMR_LAMBDA * decayedScore - (1 - MMR_LAMBDA) * maxSim * 0.08;
      if (finalScore > bestScore) {
        bestScore = finalScore;
        best = candidate;
      }
    }

    if (!best) break;
    selected.push(best);
    remaining.delete(best);
    const b = getMerchantBucket(best);
    merchantCounts.set(b, (merchantCounts.get(b) || 0) + 1);
  }

  return selected;
}

/**
 * Pick the single best Hero Featured Deal using pure RRF quality score.
 */
export function pickFeaturedProduct(products: ProductDeal[]): ProductDeal | undefined {
  if (!products.length) return undefined;
  const scores = computeRrfScores(products);
  return [...products].sort((a, b) => (scores.get(b.id) || 0) - (scores.get(a.id) || 0))[0];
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
