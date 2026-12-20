"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUp,
  Baby,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  Copy,
  ExternalLink,
  Flame,
  Home,
  Laptop,
  Plane,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Store,
  Tag,
  Ticket,
  Trash2,
  X,
} from "lucide-react";
import type { CatalogData, ProductDeal, VoucherDeal } from "@/types/deal";
import { PINNED_PROMOS } from "@/data/pinned";
import {
  cleanVoucherTitle,
  formatVnd,
  parseVoucher,
  shortDate,
  voucherSlug,
} from "@/lib/format";
import {
  pickFeaturedProduct,
  rankProductsDiversified,
  scoreVoucherEntry,
} from "@/lib/ranking";

interface Props {
  catalog: CatalogData;
}

type CategoryTab =
  | "all"
  | "fnb"
  | "tech"
  | "mom_baby"
  | "fashion"
  | "travel"
  | "vouchers";
type ProductMerchantFilter = "all" | "cellphones" | "concung" | "tiki";
type VoucherFilter = "all" | "shopee" | "tikivn" | "official";
type DiscountBucket = 0 | 15 | 30 | 50;
type PriceBucket = "all" | "under300k" | "300k-1m" | "over1m";
type SortMode = "featured" | "discount" | "price-asc" | "expiry";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

function getProductCategory(p: ProductDeal): "tech" | "mom_baby" | "other" {
  const m = `${p.merchant} ${p.domain}`.toLowerCase();
  if (m.includes("cellphones") || m.includes("hoangha") || m.includes("shopdunk")) {
    return "tech";
  }
  if (m.includes("concung")) {
    return "mom_baby";
  }
  return "other";
}

function getProductBrandMeta(p: ProductDeal): { label: string; badge: string; colorClass: string } {
  const m = `${p.merchant} ${p.domain}`.toLowerCase();
  if (m.includes("cellphones")) {
    return { label: "CellphoneS", badge: "CellphoneS Chính Hãng", colorClass: "text-red-600" };
  }
  if (m.includes("concung")) {
    return { label: "Con Cưng", badge: "Con Cưng Chính Hãng", colorClass: "text-pink-600" };
  }
  return { label: "Tiki Trading", badge: "Tiki Chính Hãng", colorClass: "text-blue-600" };
}

export default function DealHub({ catalog }: Props) {
  const [category, setCategory] = useState<CategoryTab>("all");
  const [productMerchant, setProductMerchant] = useState<ProductMerchantFilter>("all");
  const [query, setQuery] = useState("");
  const [voucherFilter, setVoucherFilter] = useState<VoucherFilter>("all");
  const [minDiscount, setMinDiscount] = useState<DiscountBucket>(0);
  const [priceBucket, setPriceBucket] = useState<PriceBucket>("all");
  const [onlyOfficial, setOnlyOfficial] = useState(false);
  const [onlyWithCode, setOnlyWithCode] = useState(false);
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [brandsExpanded, setBrandsExpanded] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [updatedTimeLabel, setUpdatedTimeLabel] = useState<string>("");
  const [sortMode, setSortMode] = useState<SortMode>("featured");
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [savedOpen, setSavedOpen] = useState(false);
  const [activeVoucher, setActiveVoucher] = useState<VoucherDeal | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [countdown, setCountdown] = useState({ h: "00", m: "00", s: "00", slot: 18 });
  const searchRef = useRef<HTMLInputElement>(null);
  const brandStripRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem("radadeal_saved_v2") || "[]");
      if (Array.isArray(stored)) {
        const clean = Array.from(
          new Set(stored.filter((x): x is string => typeof x === "string" && x.length > 0))
        );
        setSavedIds(clean);
      }
    } catch {
      // ignore corrupted storage or private mode errors
    }
  }, []);

  useEffect(() => {
    const anyDrawerOpen = savedOpen || Boolean(activeVoucher) || filterDrawerOpen;
    if (!anyDrawerOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [savedOpen, activeVoucher, filterDrawerOpen]);

  useEffect(() => {
    const updateClock = () => {
      const slots = [0, 9, 12, 15, 18, 20];
      const now = new Date();
      let nextH = slots.find((h) => h > now.getHours());
      const target = new Date(now);
      if (nextH === undefined) {
        nextH = 0;
        target.setDate(target.getDate() + 1);
      }
      target.setHours(nextH, 0, 0, 0);
      const diff = Math.max(0, Math.floor((target.getTime() - now.getTime()) / 1000));
      setCountdown({
        h: String(Math.floor(diff / 3600)).padStart(2, "0"),
        m: String(Math.floor((diff % 3600) / 60)).padStart(2, "0"),
        s: String(diff % 60).padStart(2, "0"),
        slot: nextH,
      });
    };
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const onScroll = () => setShowBackToTop(window.scrollY > 520);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!catalog.updated_at) return;
    try {
      const dt = new Date(catalog.updated_at);
      if (!Number.isNaN(dt.getTime())) {
        const hh = String(dt.getHours()).padStart(2, "0");
        const mm = String(dt.getMinutes()).padStart(2, "0");
        setUpdatedTimeLabel(`${hh}:${mm}`);
      }
    } catch {
      // ignore date parse error
    }
  }, [catalog.updated_at]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "Escape") {
        setActiveVoucher(null);
        setSavedOpen(false);
        setFilterDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 2200);
  };

  const persistSaved = (next: string[]) => {
    try {
      localStorage.setItem("radadeal_saved_v2", JSON.stringify(next));
    } catch {
      // ignore QuotaExceededError / private-mode storage restrictions
    }
  };

  const toggleSave = (id: string) => {
    setSavedIds((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((x) => x !== id) : [...prev, id];
      persistSaved(next);
      showToast(exists ? "Đã bỏ lưu" : "Đã lưu vào danh sách của bạn");
      return next;
    });
  };

  const clearAllSaved = () => {
    setSavedIds([]);
    persistSaved([]);
    showToast("Đã xóa toàn bộ danh sách đã lưu");
  };

  const copyCode = (code: string, key: string) => {
    navigator.clipboard?.writeText(code).catch(() => { });
    setCopiedKey(key);
    showToast(`Đã copy mã ${code}`);
    setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1800);
  };

  const copyAndGo = (code: string | null, url: string) => {
    if (code) {
      navigator.clipboard?.writeText(code).catch(() => { });
      showToast(`Đã copy mã ${code} — Đang mở sàn...`);
    } else {
      showToast("Đang mở ưu đãi chính hãng...");
    }
    setTimeout(() => window.open(url, "_blank", "noopener,noreferrer"), 260);
  };

  const q = query.trim().toLowerCase();
  const isPureBrandTab =
    category === "fnb" || category === "fashion" || category === "travel";
  const supportsPriceFacet =
    category === "all" || category === "tech" || category === "mom_baby";
  const supportsVoucherFacet = category === "all" || category === "vouchers";

  const handleCategoryChange = (next: CategoryTab) => {
    setCategory(next);
    setProductMerchant("all");
    if (next === "fnb" || next === "fashion" || next === "travel") {
      setMinDiscount(0);
      setPriceBucket("all");
      setOnlyOfficial(false);
      setOnlyWithCode(false);
      setVoucherFilter("all");
    } else if (next === "tech" || next === "mom_baby") {
      setOnlyOfficial(false);
      setOnlyWithCode(false);
      setVoucherFilter("all");
    } else if (next === "vouchers") {
      setPriceBucket("all");
    }
  };

  // Brand promos don't have fixed % discounts, product prices, or manual coupon codes.
  // Hide them whenever a strict product/voucher facet is active so matching results appear immediately at the top.
  const hidePromosByFacet = minDiscount > 0 || priceBucket !== "all" || onlyWithCode;

  const baseFilteredPromos = useMemo(() => {
    if (hidePromosByFacet) return [];
    if (!q) return PINNED_PROMOS;
    return PINNED_PROMOS.filter(
      (item) =>
        item.brand.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.categoryLabel.toLowerCase().includes(q)
    );
  }, [q, hidePromosByFacet]);

  const filteredPromos = useMemo(() => {
    if (category === "vouchers") return [];
    if (category === "all") return baseFilteredPromos;
    return baseFilteredPromos.filter((item) => item.category === category);
  }, [baseFilteredPromos, category]);

  const matchesPriceBucket = (price: number, bucket: PriceBucket) => {
    if (bucket === "all") return true;
    if (bucket === "under300k") return price < 300_000;
    if (bucket === "300k-1m") return price >= 300_000 && price <= 1_000_000;
    return price > 1_000_000;
  };

  const baseFilteredProducts = useMemo(() => {
    // Products don't have manual voucher codes; hide them when user specifically asks for copyable codes.
    if (onlyWithCode) return [];
    const list = catalog.products.filter((p) => {
      if (minDiscount > 0 && p.discount_pct < minDiscount) return false;
      if (!matchesPriceBucket(p.sale_price, priceBucket)) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.domain.toLowerCase().includes(q) ||
        p.merchant.toLowerCase().includes(q)
      );
    });
    if (sortMode === "discount") {
      return [...list].sort((a, b) => b.discount_pct - a.discount_pct);
    }
    if (sortMode === "price-asc") {
      return [...list].sort((a, b) => a.sale_price - b.sale_price);
    }
    return rankProductsDiversified(list);
  }, [catalog.products, q, sortMode, minDiscount, priceBucket, onlyWithCode]);

  const filteredProducts = useMemo(() => {
    let list = baseFilteredProducts;
    if (category === "tech") {
      list = list.filter((p) => getProductCategory(p) === "tech");
    } else if (category === "mom_baby") {
      list = list.filter((p) => getProductCategory(p) === "mom_baby");
    } else if (category !== "all") {
      return [];
    }
    if (category === "all" && productMerchant !== "all") {
      list = list.filter((p) => {
        const m = `${p.merchant} ${p.domain}`.toLowerCase();
        if (productMerchant === "cellphones") return m.includes("cellphones");
        if (productMerchant === "concung") return m.includes("concung");
        return !m.includes("cellphones") && !m.includes("concung");
      });
    }
    return list;
  }, [baseFilteredProducts, category, productMerchant]);

  const enrichedVouchers = useMemo(() => {
    return catalog.vouchers.map((v) => ({
      voucher: v,
      meta: parseVoucher(v),
      slug: voucherSlug(v),
      cleanTitle: cleanVoucherTitle(v.title),
    }));
  }, [catalog.vouchers]);

  const baseFilteredVouchers = useMemo(() => {
    // Vouchers don't have product prices; hide them when user filters by product price range.
    if (priceBucket !== "all") return [];
    return enrichedVouchers.filter(({ voucher, meta }) => {
      if ((voucherFilter === "official" || onlyOfficial) && !meta.isOfficial) return false;
      if (onlyWithCode && !voucher.coupon_code) return false;
      if (minDiscount > 0 && (meta.discountPct === null || meta.discountPct < minDiscount)) {
        return false;
      }
      if (!q) return true;
      return (
        voucher.title.toLowerCase().includes(q) ||
        voucher.shop_name.toLowerCase().includes(q) ||
        (voucher.coupon_code || "").toLowerCase().includes(q)
      );
    });
  }, [enrichedVouchers, voucherFilter, q, minDiscount, onlyOfficial, onlyWithCode, priceBucket]);

  const filteredVouchers = useMemo(() => {
    const list = baseFilteredVouchers.filter(({ voucher }) => {
      if (voucherFilter === "shopee" && voucher.merchant.toLowerCase() !== "shopee") return false;
      if (voucherFilter === "tikivn" && voucher.merchant.toLowerCase() !== "tikivn") return false;
      return true;
    });
    if (sortMode === "discount") {
      return [...list].sort((a, b) => b.meta.score - a.meta.score);
    }
    if (sortMode === "expiry") {
      return [...list].sort((a, b) =>
        (a.voucher.end_time || "9999").localeCompare(b.voucher.end_time || "9999")
      );
    }
    return [...list].sort(
      (a, b) => scoreVoucherEntry(b.voucher, b.meta) - scoreVoucherEntry(a.voucher, a.meta)
    );
  }, [baseFilteredVouchers, voucherFilter, sortMode]);

  const activeFilterChips = useMemo(() => {
    const chips: { key: string; label: string; clear: () => void }[] = [];
    if (minDiscount > 0) {
      chips.push({
        key: "discount",
        label: `Giảm từ ${minDiscount}%+`,
        clear: () => setMinDiscount(0),
      });
    }
    if (priceBucket !== "all") {
      const labels: Record<PriceBucket, string> = {
        all: "",
        under300k: "Dưới 300K",
        "300k-1m": "300K – 1TR",
        over1m: "Trên 1TR",
      };
      chips.push({
        key: "price",
        label: `Giá: ${labels[priceBucket]}`,
        clear: () => setPriceBucket("all"),
      });
    }
    if (onlyOfficial) {
      chips.push({
        key: "official",
        label: "Chỉ Official / Mall",
        clear: () => setOnlyOfficial(false),
      });
    }
    if (onlyWithCode) {
      chips.push({
        key: "code",
        label: "Có mã nhập tay",
        clear: () => setOnlyWithCode(false),
      });
    }
    if (voucherFilter !== "all") {
      const vLabels: Record<VoucherFilter, string> = {
        all: "",
        shopee: "Sàn: Shopee",
        tikivn: "Sàn: Tiki",
        official: "Official Store",
      };
      chips.push({
        key: "vfilter",
        label: vLabels[voucherFilter],
        clear: () => setVoucherFilter("all"),
      });
    }
    if (productMerchant !== "all") {
      const mLabels: Record<ProductMerchantFilter, string> = {
        all: "",
        cellphones: "Cửa hàng: CellphoneS",
        concung: "Cửa hàng: Con Cưng",
        tiki: "Cửa hàng: Tiki",
      };
      chips.push({
        key: "merchant",
        label: mLabels[productMerchant],
        clear: () => setProductMerchant("all"),
      });
    }
    return chips;
  }, [minDiscount, priceBucket, onlyOfficial, onlyWithCode, voucherFilter, productMerchant]);

  const resetAllFilters = () => {
    setQuery("");
    setCategory("all");
    setProductMerchant("all");
    setVoucherFilter("all");
    setMinDiscount(0);
    setPriceBucket("all");
    setOnlyOfficial(false);
    setOnlyWithCode(false);
  };

  const featuredProduct: ProductDeal | undefined = useMemo(
    () => pickFeaturedProduct(catalog.products),
    [catalog.products]
  );

  const savedPromos = PINNED_PROMOS.filter((item) => savedIds.includes(`f:${item.id}`));
  const savedProducts = catalog.products.filter((p) => savedIds.includes(`p:${p.id}`));
  const savedVouchers = enrichedVouchers.filter(({ voucher }) =>
    savedIds.includes(`v:${voucher.id}`)
  );
  const visibleSavedCount = savedPromos.length + savedProducts.length + savedVouchers.length;

  const shopeeCount = baseFilteredVouchers.filter(
    ({ voucher }) => voucher.merchant.toLowerCase() === "shopee"
  ).length;
  const tikiCount = baseFilteredVouchers.filter(
    ({ voucher }) => voucher.merchant.toLowerCase() === "tikivn"
  ).length;

  const techProductCount = baseFilteredProducts.filter(
    (p) => getProductCategory(p) === "tech"
  ).length;
  const momBabyProductCount = baseFilteredProducts.filter(
    (p) => getProductCategory(p) === "mom_baby"
  ).length;

  const showPromos = filteredPromos.length > 0;
  const showProducts =
    (category === "all" || category === "tech" || category === "mom_baby") &&
    filteredProducts.length > 0;
  const showVouchers =
    (category === "all" || category === "vouchers") &&
    (filteredVouchers.length > 0 || (category === "vouchers" && priceBucket === "all"));

  const totalCount =
    filteredPromos.length +
    filteredProducts.length +
    (category === "all" || category === "vouchers" ? filteredVouchers.length : 0);

  const hasAnyVisible =
    showPromos || showProducts || (showVouchers && filteredVouchers.length > 0);

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Glass Navbar */}
      <header className="sticky top-0 z-40 border-b border-zinc-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <a href={`${BASE_PATH}/`} className="flex items-center gap-2.5 group">
            <img
              src={`${BASE_PATH}/assets/avatar.jpg`}
              alt="Rada Deal"
              className="h-9 w-9 rounded-xl shadow-xs ring-1 ring-black/5 transition-transform group-hover:scale-105"
            />
            <div className="leading-tight">
              <span className="font-display block text-[17px] font-extrabold tracking-tight text-zinc-950">
                RADA DEAL
              </span>
              <span className="block text-[11px] font-semibold text-zinc-500">
                Săn deal giá thật
              </span>
            </div>
          </a>

          {/* Desktop Search */}
          <div className="relative hidden flex-1 max-w-md md:block">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm Highlands, CellphoneS, Con Cưng, Trip.com..."
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 py-2 pl-10 pr-14 text-sm text-zinc-900 placeholder:text-zinc-400 transition focus:border-zinc-900 focus:bg-white focus:outline-none focus:ring-4 focus:ring-zinc-900/5"
            />
            <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded-md border border-zinc-200 bg-white px-1.5 py-0.5 text-[11px] font-semibold text-zinc-400">
              ⌘K
            </kbd>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSavedOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-sm font-semibold text-zinc-700 transition hover:border-zinc-900 hover:text-zinc-950"
            >
              <Bookmark className="h-4 w-4 text-[#FF4D1C]" />
              <span className="hidden sm:inline">Đã lưu</span>
              <span className="tabular-nums rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-bold text-zinc-900">
                {visibleSavedCount}
              </span>
            </button>
            <a
              href="https://www.facebook.com/radadealvn/"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden rounded-xl bg-zinc-950 px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#FF4D1C] sm:inline-flex"
            >
              Theo dõi Fanpage
            </a>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {/* Hero Split */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left Hero Card */}
          <div className="flex flex-col justify-between rounded-3xl border border-zinc-200/80 bg-white p-6 shadow-xs sm:p-8 lg:col-span-7">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200/70">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                  Đang mở {totalCount} ưu đãi chính hãng
                </div>
                {updatedTimeLabel && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2.5 py-1 text-[11px] font-semibold text-zinc-500">
                    <Check className="h-3 w-3 text-emerald-600" />
                    Cập nhật {updatedTimeLabel}
                  </span>
                )}
              </div>

              <h1 className="font-display mt-3.5 text-3xl font-extrabold tracking-tight text-zinc-950 sm:text-4xl lg:text-[40px] lg:leading-[1.12]">
                Săn deal <span className="text-[#FF4D1C]">giá thật</span>,<br />
                chọn lọc mỗi ngày.
              </h1>

              <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-zinc-600">
                Tổng hợp ưu đãi Highlands, CellphoneS, Con Cưng, Trip.com và kho mã giảm giá
                chính hãng. Không sale ảo, không link rác.
              </p>

              {/* Quick Trending Search Chips (1-tap intent) */}
              <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-zinc-400">Tìm nhanh:</span>
                {["CellphoneS", "Con Cưng", "Highlands", "Trip.com", "Official", "IELTS"].map(
                  (kw) => (
                    <button
                      key={kw}
                      type="button"
                      onClick={() => {
                        setCategory("all");
                        setQuery(kw);
                      }}
                      className={`rounded-full border px-2.5 py-0.5 text-[11.5px] font-semibold transition ${query.toLowerCase() === kw.toLowerCase()
                        ? "border-zinc-950 bg-zinc-950 text-white"
                        : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:border-zinc-900 hover:bg-white hover:text-zinc-950"
                        }`}
                    >
                      {kw}
                    </button>
                  )
                )}
              </div>

              {/* Mobile Search */}
              <div className="relative mt-4 md:hidden">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Tìm Highlands, CellphoneS, Con Cưng, Trip.com..."
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50 py-2.5 pl-10 pr-4 text-sm text-zinc-900 focus:border-zinc-900 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {/* Flash-sale Schedule Strip + Hourly Drop Slots (BlogGiamGia pattern) */}
            <div className="mt-5 rounded-2xl bg-zinc-950 px-5 py-3.5 text-white">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FF4D1C]/20 text-[#FF4D1C]">
                    <Clock className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <div className="text-[10.5px] font-semibold uppercase tracking-wider text-zinc-400">
                      Lịch tung mã hôm nay
                    </div>
                    <div className="font-display text-sm font-bold text-white">
                      Khung kế tiếp: {countdown.slot}:00
                    </div>
                  </div>
                </div>
                <div className="tabular-nums flex items-center gap-1.5 font-display text-base font-extrabold">
                  <span className="rounded-lg bg-white/10 px-2 py-1">{countdown.h}</span>
                  <span className="text-zinc-500">:</span>
                  <span className="rounded-lg bg-white/10 px-2 py-1">{countdown.m}</span>
                  <span className="text-zinc-500">:</span>
                  <span className="rounded-lg bg-[#FF4D1C] px-2 py-1 text-white">
                    {countdown.s}
                  </span>
                </div>
              </div>
              <div className="mt-3 flex items-center gap-1.5 overflow-x-auto border-t border-white/10 pt-2.5">
                {[0, 9, 12, 15, 18, 20].map((slot) => {
                  const isNext = countdown.slot === slot;
                  return (
                    <span
                      key={slot}
                      className={`shrink-0 rounded-lg px-2.5 py-1 font-display text-[11px] font-bold transition ${isNext
                        ? "bg-[#FF4D1C] text-white shadow-xs"
                        : "bg-white/5 text-zinc-400"
                        }`}
                    >
                      {slot}H{isNext ? " · Sắp mở" : ""}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Featured Real Product Card */}
          {featuredProduct && (
            <div className="relative flex flex-col justify-between overflow-hidden rounded-3xl border border-zinc-200/80 bg-white p-6 shadow-xs lg:col-span-5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF1EC] px-3 py-1 text-xs font-bold text-[#FF4D1C]">
                  <Flame className="h-3.5 w-3.5 fill-[#FF4D1C]" />
                  Deal nổi bật nhất hôm nay
                </span>
                <span className="rounded-full bg-zinc-950 px-2.5 py-1 font-display text-xs font-extrabold text-white">
                  -{featuredProduct.discount_pct}%
                </span>
              </div>

              <div className="my-4 flex items-center gap-5">
                <div className="h-32 w-32 shrink-0 overflow-hidden rounded-2xl border border-zinc-100 bg-zinc-50 p-2">
                  <img
                    src={featuredProduct.image}
                    alt={featuredProduct.name}
                    className="h-full w-full object-contain"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div
                    className={`text-xs font-bold uppercase tracking-wide ${getProductBrandMeta(featuredProduct).colorClass}`}
                  >
                    {getProductBrandMeta(featuredProduct).badge}
                  </div>
                  <h2 className="font-display mt-1 line-clamp-2 text-base font-bold leading-snug text-zinc-950">
                    {featuredProduct.name}
                  </h2>
                  <div className="mt-3 flex items-baseline gap-2.5">
                    <span className="tabular-nums font-display text-2xl font-extrabold text-[#FF4D1C]">
                      {formatVnd(featuredProduct.sale_price)}
                    </span>
                    <span className="tabular-nums text-xs font-medium text-zinc-400 line-through">
                      {formatVnd(featuredProduct.price)}
                    </span>
                  </div>
                  <div className="mt-1 text-xs font-semibold text-emerald-600">
                    Tiết kiệm {formatVnd(featuredProduct.price - featuredProduct.sale_price)}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <a
                  href={featuredProduct.aff_link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#FF4D1C] px-4 py-3 font-display text-sm font-bold text-white transition hover:bg-[#E53E10]"
                >
                  <span>Săn deal này ngay</span>
                  <ArrowRight className="h-4 w-4" />
                </a>
                <button
                  type="button"
                  onClick={() => toggleSave(`p:${featuredProduct.id}`)}
                  className={`flex h-11 w-11 items-center justify-center rounded-xl border transition ${savedIds.includes(`p:${featuredProduct.id}`)
                    ? "border-[#FF4D1C] bg-[#FFF1EC] text-[#FF4D1C]"
                    : "border-zinc-200 bg-white text-zinc-500 hover:border-zinc-900 hover:text-zinc-950"
                    }`}
                  aria-label="Lưu deal nổi bật"
                >
                  <Bookmark
                    className={`h-4 w-4 ${savedIds.includes(`p:${featuredProduct.id}`) ? "fill-[#FF4D1C]" : ""
                      }`}
                  />
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Unified Category Filter Bar */}
        <section className="mt-8 flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-4">
          <div className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-zinc-100 p-1">
            {[
              {
                id: "all",
                label: "Tất cả",
                count: baseFilteredPromos.length + baseFilteredProducts.length + filteredVouchers.length,
                icon: Sparkles,
              },
              {
                id: "fnb",
                label: "Ăn uống",
                count: baseFilteredPromos.filter((x) => x.category === "fnb").length,
                icon: Coffee,
              },
              {
                id: "tech",
                label: "Công nghệ",
                count: techProductCount + baseFilteredPromos.filter((x) => x.category === "tech").length,
                icon: Laptop,
              },
              {
                id: "mom_baby",
                label: "Mẹ & Bé",
                count:
                  momBabyProductCount +
                  baseFilteredPromos.filter((x) => x.category === "mom_baby").length,
                icon: Baby,
              },
              {
                id: "fashion",
                label: "Làm đẹp",
                count: baseFilteredPromos.filter((x) => x.category === "fashion").length,
                icon: Tag,
              },
              {
                id: "travel",
                label: "Du lịch",
                count: baseFilteredPromos.filter((x) => x.category === "travel").length,
                icon: Plane,
              },
              {
                id: "vouchers",
                label: "Mã giảm giá",
                count: filteredVouchers.length,
                icon: Ticket,
              },
            ].map((t) => {
              const Icon = t.icon;
              const active = category === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleCategoryChange(t.id as CategoryTab)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-bold transition ${active
                    ? "bg-white text-zinc-950 shadow-xs"
                    : "text-zinc-500 hover:text-zinc-900"
                    }`}
                >
                  <Icon className={`h-4 w-4 ${active ? "text-[#FF4D1C]" : "text-zinc-400"}`} />
                  <span>{t.label}</span>
                  <span className="tabular-nums rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-bold text-zinc-600">
                    {t.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            {!isPureBrandTab && (
              <button
                type="button"
                onClick={() => setFilterDrawerOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-bold text-zinc-800 transition hover:border-zinc-900 md:hidden"
              >
                <SlidersHorizontal className="h-4 w-4 text-[#FF4D1C]" />
                <span>Bộ lọc</span>
                {activeFilterChips.length > 0 && (
                  <span className="rounded-full bg-[#FF4D1C] px-1.5 py-0.5 text-[11px] font-extrabold text-white">
                    {activeFilterChips.length}
                  </span>
                )}
              </button>
            )}
            {!isPureBrandTab && (
              <>
                <SlidersHorizontal className="hidden h-4 w-4 text-zinc-400 md:block" />
                <select
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                  className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold text-zinc-800 focus:border-zinc-900 focus:outline-none"
                  aria-label="Sắp xếp"
                >
                  <option value="featured">Đề xuất hôm nay</option>
                  <option value="discount">Giảm sâu nhất</option>
                  {supportsPriceFacet && <option value="price-asc">Giá thấp đến cao</option>}
                  {supportsVoucherFacet && <option value="expiry">Sắp hết hạn</option>}
                </select>
              </>
            )}
          </div>
        </section>

        {/* Hoàng Hà Mobile-style Two-Column Body: Sticky Left Filter Sidebar + Clean Right Content */}
        <div className="mt-5 flex flex-col gap-6 lg:flex-row lg:items-start">
          {!isPureBrandTab && (
            <aside className="hidden w-[252px] shrink-0 rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-xs lg:sticky lg:top-20 lg:block">
              <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
                <div className="flex items-center gap-2 text-sm font-extrabold text-zinc-950">
                  <SlidersHorizontal className="h-4 w-4 text-[#FF4D1C]" />
                  <span>Bộ lọc tìm kiếm</span>
                </div>
                {activeFilterChips.length > 0 && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="text-[11px] font-bold text-[#FF4D1C] hover:underline"
                  >
                    Đặt lại
                  </button>
                )}
              </div>

              {/* Thương hiệu (2-column rounded grid like Hoàng Hà Mobile) */}
              {supportsPriceFacet && (
                <div className="mt-4">
                  <div className="mb-2.5 text-xs font-extrabold text-zinc-900">
                    Cửa hàng
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: "all", label: "Tất cả" },
                        { id: "cellphones", label: "CellphoneS" },
                        { id: "concung", label: "Con Cưng" },
                        { id: "tiki", label: "Tiki" },
                      ] as { id: ProductMerchantFilter; label: string }[]
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setCategory("all");
                          setProductMerchant(m.id);
                        }}
                        className={`rounded-xl border px-2 py-2 text-xs font-bold transition ${productMerchant === m.id && category === "all"
                          ? "border-[#FF4D1C] bg-[#FFF1EC] text-[#FF4D1C]"
                          : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400"
                          }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Khoảng giá (Vertical list with live counts like Hoàng Hà Mobile) */}
              {supportsPriceFacet && (
                <div className="mt-5 border-t border-zinc-100 pt-4">
                  <div className="mb-2 text-xs font-extrabold text-zinc-900">
                    Khoảng giá
                  </div>
                  <div className="space-y-1">
                    {(
                      [
                        { id: "all", label: "Mọi giá", count: catalog.products.length },
                        {
                          id: "under300k",
                          label: "< 300K",
                          count: catalog.products.filter((p) => p.sale_price < 300_000).length,
                        },
                        {
                          id: "300k-1m",
                          label: "300K – 1TR",
                          count: catalog.products.filter(
                            (p) => p.sale_price >= 300_000 && p.sale_price <= 1_000_000
                          ).length,
                        },
                        {
                          id: "over1m",
                          label: "> 1TR",
                          count: catalog.products.filter((p) => p.sale_price > 1_000_000).length,
                        },
                      ] as { id: PriceBucket; label: string; count: number }[]
                    ).map((b) => {
                      const active = priceBucket === b.id;
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => {
                            setPriceBucket(b.id);
                            if (b.id !== "all") setOnlyWithCode(false);
                          }}
                          className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs font-semibold transition ${active
                            ? "bg-zinc-950 text-white"
                            : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
                            }`}
                        >
                          <span>{b.label}</span>
                          <span
                            className={`tabular-nums text-[11px] font-bold ${active ? "text-zinc-300" : "text-zinc-400"
                              }`}
                          >
                            {b.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Mức giảm tối thiểu (Vertical list with live counts) */}
              <div className="mt-5 border-t border-zinc-100 pt-4">
                <div className="mb-2 text-xs font-extrabold text-zinc-900">
                  Mức giảm tối thiểu
                </div>
                <div className="space-y-1">
                  {([0, 15, 30, 50] as DiscountBucket[]).map((pct) => {
                    const active = minDiscount === pct;
                    const count =
                      category === "vouchers"
                        ? pct === 0
                          ? enrichedVouchers.length
                          : enrichedVouchers.filter(
                            ({ meta }) => meta.discountPct !== null && meta.discountPct >= pct
                          ).length
                        : category === "tech" || category === "mom_baby"
                          ? catalog.products.filter(
                            (p) =>
                              getProductCategory(p) === category &&
                              (pct === 0 || p.discount_pct >= pct)
                          ).length
                          : (pct === 0
                            ? catalog.products.length + enrichedVouchers.length
                            : catalog.products.filter((p) => p.discount_pct >= pct).length +
                              enrichedVouchers.filter(
                                ({ meta }) => meta.discountPct !== null && meta.discountPct >= pct
                              ).length);
                    return (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => setMinDiscount(pct)}
                        className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs font-semibold transition ${active
                          ? "bg-[#FF4D1C] text-white"
                          : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
                          }`}
                      >
                        <span>{pct === 0 ? "Tất cả" : `≥ ${pct}%`}</span>
                        <span
                          className={`tabular-nums text-[11px] font-bold ${active ? "text-white/80" : "text-zinc-400"
                            }`}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tiêu chí thêm */}
              {supportsVoucherFacet && (
                <div className="mt-5 border-t border-zinc-100 pt-4 space-y-2">
                  <div className="mb-1 text-xs font-extrabold text-zinc-900">
                    Tiêu chí thêm
                  </div>
                  <button
                    type="button"
                    onClick={() => setOnlyOfficial((v) => !v)}
                    className={`flex w-full items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition ${onlyOfficial
                      ? "border-zinc-950 bg-zinc-950 text-white"
                      : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400"
                      }`}
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                    <span>Official / Mall</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOnlyWithCode((v) => {
                        const next = !v;
                        if (next) setPriceBucket("all");
                        return next;
                      });
                    }}
                    className={`flex w-full items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition ${onlyWithCode
                      ? "border-[#FF4D1C] bg-[#FFF1EC] text-[#FF4D1C]"
                      : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400"
                      }`}
                  >
                    <Ticket className="h-3.5 w-3.5" />
                    <span>Có mã Voucher</span>
                  </button>
                </div>
              )}

              <div className="mt-4 border-t border-zinc-100 pt-3 text-center text-[11.5px] font-bold text-zinc-500">
                Đang hiển thị <span className="text-zinc-950">{totalCount}</span> kết quả
              </div>
            </aside>
          )}

          {/* Right Main Content Column */}
          <div className="min-w-0 flex-1">
            {/* Tablet Compact Filter Row (shown only between md and lg) */}
            {!isPureBrandTab && (
              <div className="mb-3 hidden flex-wrap items-center gap-2 rounded-2xl border border-zinc-200/80 bg-white px-4 py-2.5 md:flex lg:hidden">
                <button
                  type="button"
                  onClick={() => setFilterDrawerOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-bold text-zinc-800"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[#FF4D1C]" />
                  <span>Bộ lọc</span>
                </button>
                <span className="text-xs font-semibold text-zinc-500">{totalCount} kết quả</span>
              </div>
            )}

        {/* Applied Filter Chips (Baymard Gold Standard) */}
        {activeFilterChips.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-zinc-500">Đang lọc:</span>
            {activeFilterChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={chip.clear}
                className="inline-flex items-center gap-1 rounded-full bg-zinc-950 px-3 py-1 text-xs font-bold text-white transition hover:bg-[#FF4D1C]"
              >
                <span>{chip.label}</span>
                <X className="h-3 w-3" />
              </button>
            ))}
            <button
              type="button"
              onClick={resetAllFilters}
              className="text-xs font-bold text-[#FF4D1C] underline-offset-2 hover:underline"
            >
              Xóa tất cả
            </button>
          </div>
        )}

        {/* Global Empty State */}
        {!hasAnyVisible && (
          <div className="mt-8 rounded-3xl border border-zinc-200 bg-white px-6 py-14 text-center">
            <p className="font-display text-base font-bold text-zinc-900">
              {query.trim()
                ? `Không tìm thấy ưu đãi khớp từ khóa “${query.trim()}”`
                : "Không có ưu đãi nào khớp bộ lọc hiện tại"}
            </p>
            <p className="mt-1 text-sm text-zinc-500">
              Thử xóa bộ lọc hoặc tìm từ khóa khác như Highlands, Samsung, Official...
            </p>
            <button
              type="button"
              onClick={resetAllFilters}
              className="mt-4 rounded-full bg-zinc-950 px-5 py-2.5 text-xs font-bold text-white"
            >
              Xem tất cả ưu đãi
            </button>
          </div>
        )}

        {/* SECTION 1: COMPACT STORE STRIP (ShopBack/RetailMeNot Hybrid) OR FULL BRAND CARDS */}
        {showPromos && (
          <section className="mt-6">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Store className="h-4 w-4 text-[#FF4D1C]" />
                <h2 className="font-display text-base font-extrabold tracking-tight text-zinc-950 sm:text-lg">
                  Ưu đãi Thương hiệu
                </h2>
                <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-bold text-zinc-500">
                  {filteredPromos.length}
                </span>
              </div>

              {!isPureBrandTab && (
                <div className="flex items-center gap-1.5">
                  {!brandsExpanded && filteredPromos.length > 3 && (
                    <div className="hidden items-center gap-1 sm:flex">
                      <button
                        type="button"
                        onClick={() =>
                          brandStripRef.current?.scrollBy({ left: -320, behavior: "smooth" })
                        }
                        aria-label="Cuộn trái"
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 transition hover:border-zinc-900 hover:text-zinc-950"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          brandStripRef.current?.scrollBy({ left: 320, behavior: "smooth" })
                        }
                        aria-label="Cuộn phải"
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 transition hover:border-zinc-900 hover:text-zinc-950"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setBrandsExpanded((v) => !v)}
                    className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-bold text-zinc-600 transition hover:border-zinc-900 hover:text-zinc-950"
                  >
                    {brandsExpanded ? "Thu gọn" : "Xem tất cả"}
                  </button>
                </div>
              )}
            </div>

            {!isPureBrandTab && !brandsExpanded ? (
              /* Compact 1-Row Horizontal Store Strip (~110px tall) so Products appear right above the fold */
              <div
                ref={brandStripRef}
                className="flex gap-3 overflow-x-auto px-0.5 pb-2.5 pt-1.5 -mx-0.5 snap-x snap-mandatory [scrollbar-width:thin]"
              >
                {filteredPromos.map((promo) => {
                  const saved = savedIds.includes(`f:${promo.id}`);
                  const iconBg =
                    promo.accent === "orange"
                      ? "bg-[#EA580C]"
                      : promo.accent === "zinc"
                        ? "bg-zinc-950"
                        : promo.accent === "rose"
                          ? "bg-rose-600"
                          : promo.accent === "emerald"
                            ? "bg-emerald-600"
                            : promo.accent === "sky"
                              ? "bg-sky-600"
                              : promo.accent === "pink"
                                ? "bg-pink-600"
                                : promo.accent === "indigo"
                                  ? "bg-indigo-600"
                                  : "bg-[#B22830]";
                  const PromoIcon =
                    promo.category === "tech"
                      ? Laptop
                      : promo.category === "mom_baby"
                        ? Baby
                        : promo.category === "fashion"
                          ? Tag
                          : promo.category === "travel"
                            ? Plane
                            : Coffee;
                  return (
                    <article
                      key={promo.id}
                      className="group relative flex w-[248px] shrink-0 snap-start flex-col justify-between rounded-2xl border border-zinc-200/80 bg-white p-3.5 shadow-2xs transition hover:-translate-y-0.5 hover:border-zinc-400 hover:shadow-md"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-xs ${iconBg}`}
                          >
                            <PromoIcon className="h-4.5 w-4.5" />
                          </div>
                          <div className="min-w-0">
                            <h3 className="truncate font-display text-sm font-extrabold text-zinc-950">
                              {promo.brand}
                            </h3>
                            <span className="block truncate text-[10.5px] font-bold uppercase tracking-wide text-[#FF4D1C]">
                              {promo.badge}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleSave(`f:${promo.id}`)}
                          aria-label="Lưu ưu đãi"
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition ${saved
                            ? "bg-[#FFF1EC] text-[#FF4D1C]"
                            : "text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900"
                            }`}
                        >
                          <Bookmark className={`h-3.5 w-3.5 ${saved ? "fill-[#FF4D1C]" : ""}`} />
                        </button>
                      </div>

                      <a
                        href={promo.aff_link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-3 flex items-center justify-between rounded-xl bg-zinc-50 px-2.5 py-1.5 text-xs font-bold text-zinc-700 transition group-hover:bg-zinc-950 group-hover:text-white"
                      >
                        <span className="truncate">{promo.ctaLabel}</span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                      </a>
                    </article>
                  );
                })}
              </div>
            ) : (
              /* Expanded / Pure-Brand Tab Full Cards */
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {filteredPromos.map((promo) => {
                  const saved = savedIds.includes(`f:${promo.id}`);
                  const theme =
                    promo.accent === "orange"
                      ? {
                        card: "border-orange-200/80 from-[#FFF9F2] via-white to-[#FFF1E0] hover:border-orange-300",
                        iconBg: "bg-[#EA580C]",
                        btn: "bg-[#EA580C] hover:bg-[#C2410C]",
                        label: "text-orange-700",
                      }
                      : promo.accent === "zinc"
                        ? {
                          card: "border-zinc-200 from-zinc-50 via-white to-zinc-100/80 hover:border-zinc-400",
                          iconBg: "bg-zinc-950",
                          btn: "bg-zinc-950 hover:bg-zinc-800",
                          label: "text-zinc-700",
                        }
                        : promo.accent === "rose"
                          ? {
                            card: "border-rose-200/80 from-[#FFF5F7] via-white to-[#FFE4EA] hover:border-rose-300",
                            iconBg: "bg-rose-600",
                            btn: "bg-rose-600 hover:bg-rose-700",
                            label: "text-rose-700",
                          }
                          : promo.accent === "emerald"
                            ? {
                              card: "border-emerald-200/80 from-[#F2FDF7] via-white to-[#DCFCE7] hover:border-emerald-300",
                              iconBg: "bg-emerald-600",
                              btn: "bg-emerald-600 hover:bg-emerald-700",
                              label: "text-emerald-700",
                            }
                            : promo.accent === "sky"
                              ? {
                                card: "border-sky-200/80 from-[#F0F9FF] via-white to-[#E0F2FE] hover:border-sky-300",
                                iconBg: "bg-sky-600",
                                btn: "bg-sky-600 hover:bg-sky-700",
                                label: "text-sky-700",
                              }
                              : promo.accent === "pink"
                                ? {
                                  card: "border-pink-200/80 from-[#FDF2F8] via-white to-[#FCE7F3] hover:border-pink-300",
                                  iconBg: "bg-pink-600",
                                  btn: "bg-pink-600 hover:bg-pink-700",
                                  label: "text-pink-700",
                                }
                                : promo.accent === "indigo"
                                  ? {
                                    card: "border-indigo-200/80 from-[#EEF2FF] via-white to-[#E0E7FF] hover:border-indigo-300",
                                    iconBg: "bg-indigo-600",
                                    btn: "bg-indigo-600 hover:bg-indigo-700",
                                    label: "text-indigo-700",
                                  }
                                  : {
                                    card: "border-amber-200/80 from-[#FFFBF5] via-white to-[#FFF4E6] hover:border-amber-300",
                                    iconBg: "bg-[#B22830]",
                                    btn: "bg-[#B22830] hover:bg-[#8E1E24]",
                                    label: "text-amber-800",
                                  };
                  const PromoIcon =
                    promo.category === "tech"
                      ? Laptop
                      : promo.category === "mom_baby"
                        ? Baby
                        : promo.category === "fashion"
                          ? Tag
                          : promo.category === "travel"
                            ? Plane
                            : Coffee;
                  return (
                    <article
                      key={promo.id}
                      className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border bg-gradient-to-br p-5 shadow-xs transition duration-200 hover:-translate-y-0.5 hover:shadow-md sm:flex-row sm:items-center sm:gap-5 ${theme.card}`}
                    >
                      <div className="flex items-start gap-4">
                        <div
                          className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm ${theme.iconBg}`}
                        >
                          <PromoIcon className="h-7 w-7" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded-md px-2 py-0.5 font-display text-[10.5px] font-extrabold tracking-wide text-white ${theme.iconBg}`}
                            >
                              {promo.badge}
                            </span>
                            <span className={`text-xs font-bold ${theme.label}`}>
                              {promo.brand} · {promo.categoryLabel}
                            </span>
                          </div>
                          <h3 className="font-display mt-1.5 text-base font-extrabold leading-snug text-zinc-950">
                            {promo.title}
                          </h3>
                          <p className="mt-1 text-xs font-medium text-zinc-600">{promo.subtitle}</p>
                        </div>
                      </div>

                      <div className="mt-4 flex shrink-0 items-center gap-2 sm:mt-0">
                        <a
                          href={promo.aff_link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 font-display text-xs font-bold text-white shadow-xs transition sm:flex-initial ${theme.btn}`}
                        >
                          <span>{promo.ctaLabel}</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => toggleSave(`f:${promo.id}`)}
                          aria-label="Lưu ưu đãi"
                          className={`flex h-9 w-9 items-center justify-center rounded-xl border transition ${saved
                            ? "border-[#FF4D1C] bg-[#FFF1EC] text-[#FF4D1C]"
                            : "border-zinc-200 bg-white text-zinc-400 hover:border-zinc-900 hover:text-zinc-950"
                            }`}
                        >
                          <Bookmark className={`h-4 w-4 ${saved ? "fill-[#FF4D1C]" : ""}`} />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* SECTION 2: REAL DISCOUNTED PRODUCTS */}
        {showProducts && (
          <section className="mt-7">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Tag className="h-5 w-5 text-[#FF4D1C]" />
                <h2 className="font-display text-xl font-extrabold tracking-tight text-zinc-950">
                  {category === "tech"
                    ? "Deal công nghệ đang giảm giá thật"
                    : category === "mom_baby"
                      ? "Deal Mẹ & Bé đang giảm giá thật"
                      : "Sản phẩm chính hãng đang giảm giá thật"}
                </h2>
              </div>

              {category === "all" ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: "all", label: "Tất cả", count: baseFilteredProducts.length },
                      {
                        id: "cellphones",
                        label: "CellphoneS",
                        count: baseFilteredProducts.filter((p) =>
                          `${p.merchant} ${p.domain}`.toLowerCase().includes("cellphones")
                        ).length,
                      },
                      {
                        id: "concung",
                        label: "Con Cưng",
                        count: baseFilteredProducts.filter((p) =>
                          `${p.merchant} ${p.domain}`.toLowerCase().includes("concung")
                        ).length,
                      },
                      {
                        id: "tiki",
                        label: "Tiki",
                        count: baseFilteredProducts.filter((p) => {
                          const m = `${p.merchant} ${p.domain}`.toLowerCase();
                          return !m.includes("cellphones") && !m.includes("concung");
                        }).length,
                      },
                    ] as { id: ProductMerchantFilter; label: string; count: number }[]
                  )
                    .filter((m) => m.id === "all" || m.count > 0)
                    .map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setProductMerchant(m.id)}
                        className={`rounded-full px-3 py-1 text-xs font-bold transition ${productMerchant === m.id
                          ? "bg-zinc-950 text-white"
                          : "border border-zinc-200 bg-white text-zinc-600 hover:border-zinc-900 hover:text-zinc-950"
                          }`}
                      >
                        {m.label} <span className="opacity-65">({m.count})</span>
                      </button>
                    ))}
                </div>
              ) : (
                <span className="text-xs font-semibold text-zinc-500">
                  {filteredProducts.length} sản phẩm chính hãng
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {filteredProducts.map((p) => {
                const saved = savedIds.includes(`p:${p.id}`);
                const savedAmount = p.price - p.sale_price;
                const brandMeta = getProductBrandMeta(p);
                return (
                  <article
                    key={p.id}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-zinc-200/80 bg-white transition duration-200 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-md"
                  >
                    {/* Clean image frame (Hoàng Hà Mobile style — zero badge clutter covering product photos) */}
                    <div className="relative aspect-square overflow-hidden bg-white p-4">
                      <a href={`${BASE_PATH}/p/${p.slug}/`} className="block h-full w-full">
                        <img
                          src={p.image}
                          alt={p.name}
                          loading="lazy"
                          className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-105"
                        />
                      </a>
                      <button
                        type="button"
                        onClick={() => toggleSave(`p:${p.id}`)}
                        aria-label="Lưu sản phẩm"
                        className={`absolute right-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-full border transition ${saved
                          ? "border-[#FF4D1C] bg-[#FFF1EC] text-[#FF4D1C]"
                          : "border-zinc-200 bg-white/95 text-zinc-400 hover:text-zinc-900"
                          }`}
                      >
                        <Bookmark className={`h-3.5 w-3.5 ${saved ? "fill-[#FF4D1C]" : ""}`} />
                      </button>
                    </div>

                    <div className="flex flex-1 flex-col px-3.5 pb-3.5">
                      {/* Compact metadata pills below image (Hoàng Hà Mobile style) */}
                      <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-md bg-zinc-100 px-1.5 py-0.5 text-[10.5px] font-bold ${brandMeta.colorClass}`}
                        >
                          {brandMeta.label}
                        </span>
                        {p.discount_pct >= 30 && (
                          <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-700">
                            <Flame className="h-2.5 w-2.5 fill-amber-500 text-amber-500" />
                            HOT
                          </span>
                        )}
                      </div>

                      <a
                        href={`${BASE_PATH}/p/${p.slug}/`}
                        className="line-clamp-2 flex-1 text-[13.5px] font-semibold leading-snug text-zinc-900 transition group-hover:text-[#FF4D1C]"
                      >
                        {p.name}
                      </a>

                      {/* Price + inline soft discount pill + Tiết kiệm line */}
                      <div className="mt-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="tabular-nums font-display text-[17px] font-extrabold text-[#E11D48]">
                            {formatVnd(p.sale_price)}
                          </span>
                          <span className="rounded bg-red-50 px-1.5 py-0.5 font-display text-[11px] font-extrabold text-red-600">
                            -{p.discount_pct}%
                          </span>
                        </div>
                        <div className="tabular-nums text-[11.5px] text-zinc-400 line-through">
                          {formatVnd(p.price)}
                        </div>
                        <div className="mt-1 text-[11.5px] font-semibold text-sky-600">
                          Tiết kiệm: {formatVnd(savedAmount)}
                        </div>
                      </div>

                      <div className="mt-3 flex items-center gap-1.5">
                        <a
                          href={`${BASE_PATH}/p/${p.slug}/`}
                          className="flex-1 rounded-xl border border-zinc-200 bg-zinc-50 py-2 text-center text-[11.5px] font-bold text-zinc-700 transition hover:border-zinc-900 hover:text-zinc-950"
                        >
                          Chi tiết
                        </a>
                        <a
                          href={p.aff_link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-zinc-950 py-2 font-display text-[11.5px] font-bold text-white transition hover:bg-[#FF4D1C]"
                        >
                          <span>Săn ngay</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* SECTION 3: VOUCHERS & COUPONS */}
        {showVouchers && (
          <section className="mt-12">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Ticket className="h-5 w-5 text-[#FF4D1C]" />
                <h2 className="font-display text-xl font-extrabold tracking-tight text-zinc-950">
                  Kho mã giảm giá Shopee &amp; Tiki
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: "all", label: "Tất cả", count: baseFilteredVouchers.length },
                  { id: "shopee", label: "Shopee", count: shopeeCount },
                  ...(tikiCount > 0 ? [{ id: "tikivn", label: "Tiki", count: tikiCount }] : []),
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setVoucherFilter(f.id as VoucherFilter)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${voucherFilter === f.id
                      ? "bg-zinc-950 text-white"
                      : "border border-zinc-200 bg-white text-zinc-600 hover:border-zinc-900 hover:text-zinc-950"
                      }`}
                  >
                    {f.label} <span className="opacity-65">({f.count})</span>
                  </button>
                ))}
              </div>
            </div>

            {filteredVouchers.length === 0 ? (
              <div className="rounded-2xl border border-zinc-200 bg-white px-6 py-12 text-center">
                <p className="font-display text-base font-bold text-zinc-900">
                  Không tìm thấy mã phù hợp
                </p>
                <p className="mt-1 text-sm text-zinc-500">
                  Thử xóa từ khóa tìm kiếm hoặc chọn lại tab Tất cả.
                </p>
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="mt-4 rounded-full bg-zinc-950 px-5 py-2 text-xs font-bold text-white"
                >
                  Đặt lại bộ lọc
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {filteredVouchers.map(({ voucher, meta, slug, cleanTitle }) => {
                  const isTiki = voucher.merchant.toLowerCase() === "tikivn";
                  const saved = savedIds.includes(`v:${voucher.id}`);
                  const isCopied = copiedKey === voucher.id;

                  return (
                    <article
                      key={voucher.id}
                      onClick={() => setActiveVoucher(voucher)}
                      className="group flex cursor-pointer overflow-hidden rounded-2xl border border-zinc-200/80 bg-white transition duration-200 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-md"
                    >
                      {/* Left Ticket Stub */}
                      <div
                        className={`relative flex w-28 shrink-0 flex-col items-center justify-center gap-1.5 border-r-2 border-dashed border-white/40 px-2.5 py-4 text-center text-white sm:w-32 ${isTiki
                          ? "bg-gradient-to-br from-[#0B74E5] to-[#2596FF]"
                          : "bg-gradient-to-br from-[#EE4D2D] to-[#FF6A33]"
                          }`}
                      >
                        {voucher.image ? (
                          <img
                            src={voucher.image}
                            alt={voucher.shop_name}
                            loading="lazy"
                            className="h-11 w-11 rounded-xl border-2 border-white/60 bg-white object-cover"
                          />
                        ) : (
                          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/20 text-xs font-extrabold">
                            {isTiki ? "TIKI" : "SHOPEE"}
                          </div>
                        )}
                        <div className="tabular-nums font-display text-lg font-extrabold leading-none">
                          {meta.badge}
                        </div>
                        <div className="text-[10px] font-bold uppercase tracking-wider opacity-85">
                          {isTiki ? "Tiki" : "Shopee"}
                        </div>
                      </div>

                      {/* Right Content */}
                      <div className="flex min-w-0 flex-1 flex-col p-4">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-1.5">
                            {meta.isOfficial && (
                              <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-zinc-950 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                <ShieldCheck className="h-3 w-3 text-emerald-400" />
                                Official
                              </span>
                            )}
                            <span className="truncate text-xs font-bold text-zinc-500">
                              {voucher.shop_name}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleSave(`v:${voucher.id}`);
                            }}
                            aria-label="Lưu mã"
                            className={`shrink-0 rounded-lg p-1.5 transition ${saved
                              ? "bg-[#FFF1EC] text-[#FF4D1C]"
                              : "text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900"
                              }`}
                          >
                            <Bookmark
                              className={`h-4 w-4 ${saved ? "fill-[#FF4D1C]" : ""}`}
                            />
                          </button>
                        </div>

                        <h3 className="mt-1 line-clamp-2 text-sm font-bold leading-snug text-zinc-900 group-hover:text-[#FF4D1C]">
                          {cleanTitle}
                        </h3>

                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] font-medium text-zinc-500">
                          {meta.maxCap && <span>{meta.maxCap}</span>}
                          {meta.minOrder && <span>· {meta.minOrder}</span>}
                          <span>· HSD {shortDate(voucher.end_time)}</span>
                        </div>

                        <div className="mt-auto flex items-center gap-2 pt-3">
                          {voucher.coupon_code ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                copyCode(voucher.coupon_code!, voucher.id);
                              }}
                              className={`flex min-w-0 flex-1 items-center justify-between gap-2 rounded-xl border border-dashed px-3 py-2 text-xs font-bold transition ${isCopied
                                ? "border-emerald-500 bg-emerald-50 text-emerald-700"
                                : "border-zinc-300 bg-zinc-50 text-zinc-900 hover:border-[#FF4D1C] hover:bg-[#FFF1EC]"
                                }`}
                            >
                              <code className="truncate font-display text-[13px] font-extrabold">
                                {voucher.coupon_code}
                              </code>
                              <span className="inline-flex shrink-0 items-center gap-1 text-[11px]">
                                {isCopied ? (
                                  <>
                                    <Check className="h-3.5 w-3.5" /> Đã copy
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3.5 w-3.5" /> Copy
                                  </>
                                )}
                              </span>
                            </button>
                          ) : (
                            <span className="flex-1 text-xs font-semibold text-zinc-400">
                              Tự áp khi mở sàn
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              copyAndGo(voucher.coupon_code, voucher.aff_link);
                            }}
                            className="shrink-0 rounded-xl bg-zinc-950 px-3.5 py-2 font-display text-xs font-bold text-white transition hover:bg-[#FF4D1C]"
                          >
                            Dùng ngay
                          </button>

                          <a
                            href={`${BASE_PATH}/d/${slug}/`}
                            onClick={(e) => e.stopPropagation()}
                            title="Mở trang riêng"
                            className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-zinc-200 text-zinc-500 transition hover:border-zinc-900 hover:text-zinc-950 sm:inline-flex"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="mt-16 border-t border-zinc-200 bg-white pb-24 pt-8 md:pb-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 text-xs text-zinc-500 sm:flex-row sm:px-6">
          <div className="flex flex-col items-center gap-1 sm:items-start">
            <div className="flex items-center gap-2">
              <img
                src={`${BASE_PATH}/assets/avatar.jpg`}
                alt="Rada Deal"
                className="h-6 w-6 rounded-md"
              />
              <span className="font-display font-bold text-zinc-900">Rada Deal</span>
              <span>· Săn deal giảm thật mỗi ngày — Không sale ảo.</span>
            </div>
            <p className="text-[11px] text-zinc-400">
              Giá &amp; mã ưu đãi được đồng bộ tự động mỗi 3 giờ từ hệ thống đối tác chính hãng.
            </p>
          </div>
          <div className="flex items-center gap-4 font-semibold">
            <a
              href="https://www.facebook.com/radadealvn/"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-zinc-950"
            >
              Facebook
            </a>
            <a
              href="https://www.instagram.com/radadealvn/"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-zinc-950"
            >
              Instagram
            </a>
            <a
              href="https://www.tiktok.com/@radadealvn"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-zinc-950"
            >
              TikTok
            </a>
          </div>
        </div>
      </footer>

      {/* Mobile Sticky Bottom Navigation (ShopBack / BlogGiamGia Mobile-First Pattern) */}
      <nav
        aria-label="Điều hướng nhanh"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-zinc-200 bg-white/95 px-2 py-1.5 backdrop-blur-md md:hidden"
      >
        <button
          type="button"
          onClick={() => {
            handleCategoryChange("all");
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          className={`flex flex-col items-center gap-0.5 rounded-xl py-1 text-[10.5px] font-bold ${category === "all" ? "text-[#FF4D1C]" : "text-zinc-500"
            }`}
        >
          <Home className="h-4.5 w-4.5" />
          <span>Trang chủ</span>
        </button>
        <button
          type="button"
          onClick={() => {
            handleCategoryChange("vouchers");
            window.scrollTo({ top: 320, behavior: "smooth" });
          }}
          className={`flex flex-col items-center gap-0.5 rounded-xl py-1 text-[10.5px] font-bold ${category === "vouchers" ? "text-[#FF4D1C]" : "text-zinc-500"
            }`}
        >
          <Ticket className="h-4.5 w-4.5" />
          <span>Mã giảm</span>
        </button>
        <button
          type="button"
          onClick={() => setSavedOpen(true)}
          className="relative flex flex-col items-center gap-0.5 rounded-xl py-1 text-[10.5px] font-bold text-zinc-500"
        >
          <Bookmark className="h-4.5 w-4.5" />
          <span>Đã lưu ({visibleSavedCount})</span>
        </button>
        <button
          type="button"
          onClick={() => setFilterDrawerOpen(true)}
          className={`flex flex-col items-center gap-0.5 rounded-xl py-1 text-[10.5px] font-bold ${activeFilterChips.length > 0 ? "text-[#FF4D1C]" : "text-zinc-500"
            }`}
        >
          <SlidersHorizontal className="h-4.5 w-4.5" />
          <span>
            Bộ lọc{activeFilterChips.length > 0 ? ` (${activeFilterChips.length})` : ""}
          </span>
        </button>
      </nav>

      {/* Back to Top Floating Button */}
      {showBackToTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label="Lên đầu trang"
          className="fixed bottom-20 right-4 z-40 flex h-10 w-10 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-700 shadow-lg transition hover:border-zinc-950 hover:bg-zinc-950 hover:text-white md:bottom-6 md:right-6"
        >
          <ArrowUp className="h-4.5 w-4.5" />
        </button>
      )}

      {/* Quick-View Voucher Slide-over Drawer */}
      {activeVoucher && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-zinc-950/45 backdrop-blur-xs"
            onClick={() => setActiveVoucher(null)}
          />
          <aside className="relative z-10 flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
              <span className="font-display text-sm font-extrabold text-zinc-950">
                Chi tiết mã giảm giá
              </span>
              <button
                type="button"
                onClick={() => setActiveVoucher(null)}
                className="rounded-lg border border-zinc-200 p-1.5 text-zinc-500 hover:text-zinc-950"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {(() => {
              const meta = parseVoucher(activeVoucher);
              const slug = voucherSlug(activeVoucher);
              const cleanTitle = cleanVoucherTitle(activeVoucher.title);
              return (
                <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-5">
                  <div className="flex items-center gap-4 rounded-2xl bg-zinc-950 p-5 text-white">
                    {activeVoucher.image && (
                      <img
                        src={activeVoucher.image}
                        alt={activeVoucher.shop_name}
                        className="h-14 w-14 rounded-xl bg-white object-cover"
                      />
                    )}
                    <div>
                      <div className="font-display text-3xl font-extrabold text-[#FF4D1C]">
                        {meta.badge}
                      </div>
                      <div className="text-sm font-semibold text-zinc-300">
                        {activeVoucher.shop_name}
                      </div>
                    </div>
                  </div>

                  <div>
                    <h3 className="font-display text-lg font-bold leading-snug text-zinc-950">
                      {cleanTitle}
                    </h3>
                    <div className="mt-2 flex flex-wrap gap-2 text-xs font-semibold text-zinc-600">
                      {meta.maxCap && (
                        <span className="rounded-lg bg-zinc-100 px-2.5 py-1">{meta.maxCap}</span>
                      )}
                      {meta.minOrder && (
                        <span className="rounded-lg bg-zinc-100 px-2.5 py-1">
                          {meta.minOrder}
                        </span>
                      )}
                      <span className="rounded-lg bg-zinc-100 px-2.5 py-1">
                        HSD: {shortDate(activeVoucher.end_time)}
                      </span>
                    </div>
                  </div>

                  {activeVoucher.coupon_code && (
                    <div className="flex items-center justify-between rounded-2xl border-2 border-dashed border-[#FF4D1C] bg-[#FFF8F5] px-4 py-3">
                      <div>
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                          Mã giảm giá
                        </span>
                        <code className="font-display text-xl font-extrabold text-[#FF4D1C]">
                          {activeVoucher.coupon_code}
                        </code>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyCode(activeVoucher.coupon_code!, activeVoucher.id)}
                        className="rounded-xl bg-zinc-950 px-4 py-2 text-xs font-bold text-white"
                      >
                        Copy mã
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      copyAndGo(activeVoucher.coupon_code, activeVoucher.aff_link)
                    }
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#FF4D1C] py-3.5 font-display text-sm font-bold text-white transition hover:bg-[#E53E10]"
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>
                      {activeVoucher.coupon_code
                        ? "Copy mã & Mở sàn ngay"
                        : "Mở sàn & Dùng ưu đãi"}
                    </span>
                  </button>

                  <div className="grid grid-cols-2 gap-2.5">
                    <a
                      href={`${BASE_PATH}/d/${slug}/`}
                      className="rounded-xl border border-zinc-200 py-2.5 text-center text-xs font-bold text-zinc-700 hover:border-zinc-900"
                    >
                      Mở trang riêng
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        const url = `${catalog.base_url.replace(/\/$/, "")}/d/${slug}/`;
                        navigator.clipboard?.writeText(url).catch(() => { });
                        showToast("Đã copy link radadeal.pages.dev!");
                      }}
                      className="rounded-xl border border-zinc-200 py-2.5 text-xs font-bold text-zinc-700 hover:border-zinc-900"
                    >
                      Copy link chia sẻ
                    </button>
                  </div>
                </div>
              );
            })()}
          </aside>
        </div>
      )}

      {/* Saved Deals Slide-over Drawer */}
      {savedOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-zinc-950/45 backdrop-blur-xs"
            onClick={() => setSavedOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
              <span className="font-display text-sm font-extrabold text-zinc-950">
                Deal đã lưu ({visibleSavedCount})
              </span>
              <div className="flex items-center gap-2">
                {visibleSavedCount > 0 && (
                  <button
                    type="button"
                    onClick={clearAllSaved}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-bold text-zinc-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Xóa tất cả</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSavedOpen(false)}
                  aria-label="Đóng danh sách đã lưu"
                  className="rounded-lg border border-zinc-200 p-1.5 text-zinc-500 hover:text-zinc-950"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              {visibleSavedCount === 0 ? (
                <div className="py-12 text-center text-sm text-zinc-500">
                  Chưa có deal nào được lưu. Bấm biểu tượng Bookmark trên bất kỳ deal nào để ghim
                  dùng sau!
                </div>
              ) : (
                <>
                  {savedPromos.map((promo) => {
                    const PromoIcon =
                      promo.category === "tech"
                        ? Laptop
                        : promo.category === "mom_baby"
                          ? Baby
                          : promo.category === "fashion"
                            ? Tag
                            : promo.category === "travel"
                              ? Plane
                              : Coffee;
                    return (
                      <div
                        key={promo.id}
                        className="flex items-center gap-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3"
                      >
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-zinc-950 text-white">
                          <PromoIcon className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-bold text-zinc-900">
                            {promo.brand}
                          </div>
                          <div className="truncate text-xs text-zinc-500">{promo.title}</div>
                        </div>
                        <a
                          href={promo.aff_link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="shrink-0 rounded-lg bg-[#FF4D1C] px-3 py-1.5 text-xs font-bold text-white"
                        >
                          Nhận
                        </a>
                        <button
                          type="button"
                          onClick={() => toggleSave(`f:${promo.id}`)}
                          aria-label={`Bỏ lưu ${promo.brand}`}
                          className="shrink-0 rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-200/70 hover:text-zinc-900"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                  {savedProducts.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center gap-3 rounded-xl border border-zinc-200 p-3"
                    >
                      <img
                        src={p.image}
                        alt={p.name}
                        className="h-12 w-12 shrink-0 rounded-lg bg-zinc-50 object-contain p-1"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-bold text-zinc-900">{p.name}</div>
                        <div className="font-display text-sm font-extrabold text-[#FF4D1C]">
                          {formatVnd(p.sale_price)}
                        </div>
                      </div>
                      <a
                        href={p.aff_link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="shrink-0 rounded-lg bg-zinc-950 px-3 py-1.5 text-xs font-bold text-white"
                      >
                        Mở
                      </a>
                      <button
                        type="button"
                        onClick={() => toggleSave(`p:${p.id}`)}
                        aria-label={`Bỏ lưu ${p.name}`}
                        className="shrink-0 rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                  {savedVouchers.map(({ voucher, meta }) => (
                    <div
                      key={voucher.id}
                      className="flex items-center gap-3 rounded-xl border border-zinc-200 p-3"
                    >
                      <span className="shrink-0 rounded-lg bg-[#FFF1EC] px-2.5 py-1.5 font-display text-xs font-extrabold text-[#FF4D1C]">
                        {meta.badge}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-bold text-zinc-900">
                          {voucher.shop_name}
                        </div>
                        <div className="truncate text-xs text-zinc-500">
                          {voucher.coupon_code || "Ưu đãi tự áp"}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyAndGo(voucher.coupon_code, voucher.aff_link)}
                        className="shrink-0 rounded-lg bg-[#FF4D1C] px-3 py-1.5 text-xs font-bold text-white"
                      >
                        Dùng
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleSave(`v:${voucher.id}`)}
                        aria-label={`Bỏ lưu ${voucher.shop_name}`}
                        className="shrink-0 rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Mobile Filter Drawer */}
      {filterDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end md:hidden">
          <div
            className="fixed inset-0 bg-zinc-950/45 backdrop-blur-xs"
            onClick={() => setFilterDrawerOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-full max-w-xs flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
              <span className="font-display text-sm font-extrabold text-zinc-950">
                Bộ lọc thông minh
              </span>
              <button
                type="button"
                onClick={() => setFilterDrawerOpen(false)}
                className="rounded-lg border border-zinc-200 p-1.5 text-zinc-500"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 space-y-6 overflow-y-auto p-5">
              <div>
                <div className="mb-2.5 text-xs font-extrabold uppercase tracking-wider text-zinc-400">
                  Mức giảm tối thiểu
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {([0, 15, 30, 50] as DiscountBucket[]).map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setMinDiscount(pct)}
                      className={`rounded-xl py-2.5 text-xs font-bold transition ${minDiscount === pct
                        ? "bg-[#FF4D1C] text-white"
                        : "bg-zinc-100 text-zinc-700"
                        }`}
                    >
                      {pct === 0 ? "Tất cả" : `Giảm ≥ ${pct}%`}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-2.5 text-xs font-extrabold uppercase tracking-wider text-zinc-400">
                  Tầm giá sản phẩm
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: "all", label: "Mọi giá" },
                      { id: "under300k", label: "Dưới 300K" },
                      { id: "300k-1m", label: "300K – 1TR" },
                      { id: "over1m", label: "Trên 1TR" },
                    ] as { id: PriceBucket; label: string }[]
                  ).map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setPriceBucket(b.id)}
                      className={`rounded-xl py-2.5 text-xs font-bold transition ${priceBucket === b.id
                        ? "bg-zinc-950 text-white"
                        : "bg-zinc-100 text-zinc-700"
                        }`}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="text-xs font-extrabold uppercase tracking-wider text-zinc-400">
                  Tiêu chí khác
                </div>
                <button
                  type="button"
                  onClick={() => setOnlyOfficial((v) => !v)}
                  className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-3 text-xs font-bold ${onlyOfficial
                    ? "border-zinc-950 bg-zinc-950 text-white"
                    : "border-zinc-200 bg-white text-zinc-700"
                    }`}
                >
                  <span>Chỉ Official Store / Mall</span>
                  <ShieldCheck className="h-4 w-4 text-emerald-500" />
                </button>
                <button
                  type="button"
                  onClick={() => setOnlyWithCode((v) => !v)}
                  className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-3 text-xs font-bold ${onlyWithCode
                    ? "border-[#FF4D1C] bg-[#FFF1EC] text-[#FF4D1C]"
                    : "border-zinc-200 bg-white text-zinc-700"
                    }`}
                >
                  <span>Chỉ mã có Code nhập tay</span>
                  <Ticket className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex gap-2 border-t border-zinc-200 p-4">
              <button
                type="button"
                onClick={resetAllFilters}
                className="rounded-xl border border-zinc-200 px-4 py-3 text-xs font-bold text-zinc-700"
              >
                Đặt lại
              </button>
              <button
                type="button"
                onClick={() => setFilterDrawerOpen(false)}
                className="flex-1 rounded-xl bg-[#FF4D1C] py-3 font-display text-xs font-bold text-white"
              >
                Xem {totalCount} ưu đãi
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-zinc-950 px-5 py-2.5 text-xs font-bold text-white shadow-xl"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
