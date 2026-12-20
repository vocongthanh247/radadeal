import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  BadgeCheck,
  CheckCircle2,
  ChevronRight,
  Clock,
  ExternalLink,
  Flame,
  ShieldCheck,
  Sparkles,
  Tag,
  Truck,
} from "lucide-react";
import { loadCatalog } from "@/lib/catalog";
import { formatVnd } from "@/lib/format";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

export function generateStaticParams() {
  const catalog = loadCatalog();
  return catalog.products.map((p) => ({ slug: p.slug }));
}

function getBrandMeta(
  merchant: string,
  domain: string
): { name: string; fullLabel: string; category: string; color: string; pillBg: string } {
  const m = `${merchant} ${domain}`.toLowerCase();
  if (m.includes("cellphones")) {
    return {
      name: "CellphoneS",
      fullLabel: "CellphoneS Chính Hãng",
      category: "Công nghệ",
      color: "text-red-600",
      pillBg: "bg-red-50 text-red-700 ring-red-200/70",
    };
  }
  if (m.includes("concung")) {
    return {
      name: "Con Cưng",
      fullLabel: "Con Cưng Chính Hãng",
      category: "Mẹ & Bé",
      color: "text-pink-600",
      pillBg: "bg-pink-50 text-pink-700 ring-pink-200/70",
    };
  }
  if (m.includes("hoangha")) {
    return {
      name: "Hoàng Hà Mobile",
      fullLabel: "Hoàng Hà Mobile",
      category: "Công nghệ",
      color: "text-emerald-700",
      pillBg: "bg-emerald-50 text-emerald-700 ring-emerald-200/70",
    };
  }
  return {
    name: "Tiki",
    fullLabel: "Tiki Trading Chính Hãng",
    category: "Sàn TMĐT",
    color: "text-blue-600",
    pillBg: "bg-blue-50 text-blue-700 ring-blue-200/70",
  };
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const catalog = loadCatalog();
  const product = catalog.products.find((p) => p.slug === slug);

  if (!product) {
    notFound();
  }

  const brand = getBrandMeta(product.merchant, product.domain);
  const savings = Math.max(0, product.price - product.sale_price);
  const sidebarPicks = catalog.products
    .filter((p) => p.id !== product.id)
    .sort((a, b) => Math.abs(a.sale_price - product.sale_price) - Math.abs(b.sale_price - product.sale_price))
    .slice(0, 4);
  const related = catalog.products
    .filter((p) => p.id !== product.id)
    .sort((a, b) => {
      const sameBrandA = a.merchant === product.merchant ? 1 : 0;
      const sameBrandB = b.merchant === product.merchant ? 1 : 0;
      if (sameBrandB !== sameBrandA) return sameBrandB - sameBrandA;
      return b.discount_pct - a.discount_pct;
    })
    .slice(0, 10);

  return (
    <div className="min-h-screen bg-[#F5F5F7] pb-24 md:pb-12">
      {/* Top Glass Header — Full Wide Screen */}
      <header className="sticky top-0 z-40 border-b border-zinc-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1520px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2.5 group">
            <img
              src={`${BASE_PATH}/assets/avatar.jpg`}
              alt="Rada Deal"
              className="h-9 w-9 rounded-xl shadow-xs ring-1 ring-black/5 transition-transform group-hover:scale-105"
            />
            <div className="leading-tight">
              <span className="font-display block text-[16px] font-extrabold tracking-tight text-zinc-950">
                RADA DEAL
              </span>
              <span className="block text-[11px] font-semibold text-zinc-500">
                Săn deal giá thật
              </span>
            </div>
          </Link>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs font-bold text-zinc-700 transition hover:border-zinc-950 hover:text-zinc-950"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Tất cả {catalog.products.length + catalog.vouchers.length} ưu đãi</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-[1520px] px-4 pt-5 sm:px-6 sm:pt-6 lg:px-8">
        {/* Breadcrumb (CellphoneS / FPT Shop style) */}
        <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-1.5 text-xs font-medium text-zinc-500">
          <Link href="/" className="hover:text-zinc-950">
            Trang chủ
          </Link>
          <ChevronRight className="h-3.5 w-3.5 text-zinc-400" />
          <span>{brand.category}</span>
          <ChevronRight className="h-3.5 w-3.5 text-zinc-400" />
          <span className={brand.color}>{brand.name}</span>
          <ChevronRight className="h-3.5 w-3.5 text-zinc-400" />
          <span className="max-w-[240px] truncate font-semibold text-zinc-900 sm:max-w-lg">
            {product.name}
          </span>
        </nav>

        {/* Full-Width 3-Column Widescreen PDP Layout (fills left & right cleanly on Desktop) */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
          {/* Main Product Card (Col 1 + Col 2) */}
          <div className="grid grid-cols-1 gap-6 rounded-3xl border border-zinc-200/80 bg-white p-4 shadow-xs sm:p-6 md:grid-cols-12 lg:col-span-9 lg:gap-8 lg:p-7">
            {/* Left Column: Product Gallery & Trust Strip */}
            <div className="md:col-span-6">
              <div className="relative flex aspect-square items-center justify-center overflow-hidden rounded-2xl border border-zinc-100 bg-white p-6 sm:p-8">
                <img
                  src={product.image}
                  alt={product.name}
                  className="h-full w-full object-contain transition-transform duration-300 hover:scale-105"
                />
                <div className="absolute left-4 top-4 flex items-center gap-1.5">
                  <span className="rounded-xl bg-[#FF4D1C] px-3 py-1.5 font-display text-sm font-extrabold text-white shadow-sm">
                    -{product.discount_pct}%
                  </span>
                  {product.discount_pct >= 30 && (
                    <span className="inline-flex items-center gap-1 rounded-xl bg-zinc-950 px-2.5 py-1.5 font-display text-xs font-extrabold text-amber-400 shadow-sm">
                      <Flame className="h-3.5 w-3.5 fill-amber-400" />
                      DEAL HOT
                    </span>
                  )}
                </div>
              </div>

              {/* Trust Micro-Bar below image */}
              <div className="mt-4 grid grid-cols-3 gap-2.5">
                {[
                  { icon: ShieldCheck, title: "Chính hãng 100%", sub: `Bán bởi ${brand.name}` },
                  { icon: Truck, title: "Giao hàng chuẩn", sub: "Theo chính sách hãng" },
                  { icon: Clock, title: "Giá đồng bộ", sub: "Cập nhật mỗi 3 giờ" },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.title}
                      className="flex flex-col items-center rounded-2xl border border-zinc-100 bg-zinc-50/80 px-2 py-3 text-center"
                    >
                      <Icon className="h-4.5 w-4.5 text-emerald-600" />
                      <span className="mt-1.5 text-[11px] font-bold text-zinc-900">
                        {item.title}
                      </span>
                      <span className="text-[10px] font-medium text-zinc-500">{item.sub}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Middle Column: Title, Price Box, Highlights, Primary CTA */}
            <div className="flex flex-col md:col-span-6">
              {/* Brand & Verified Badges */}
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ring-1 ${brand.pillBg}`}
                >
                  <BadgeCheck className="h-3.5 w-3.5" />
                  {brand.fullLabel}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200/70">
                  <CheckCircle2 className="h-3 w-3" />
                  Đã kiểm tra link sống
                </span>
              </div>

              <h1 className="font-display mt-3 text-xl font-extrabold leading-snug tracking-tight text-zinc-950 sm:text-2xl lg:text-[26px]">
                {product.name}
              </h1>

              {/* Signature Price Highlight Box */}
              <div className="mt-5 rounded-2xl border border-orange-200/80 bg-gradient-to-br from-[#FFF7F4] via-white to-[#FFF1EC] p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500">
                    Giá ưu đãi hôm nay
                  </span>
                  <span className="rounded-lg bg-[#FF4D1C] px-2 py-0.5 font-display text-xs font-extrabold text-white">
                    Giảm {product.discount_pct}%
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-baseline gap-3">
                  <span className="tabular-nums font-display text-3xl font-extrabold tracking-tight text-[#FF4D1C] sm:text-4xl">
                    {formatVnd(product.sale_price)}
                  </span>
                  <span className="tabular-nums text-base font-semibold text-zinc-400 line-through">
                    {formatVnd(product.price)}
                  </span>
                </div>
                <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200/70">
                  <Tag className="h-3.5 w-3.5" />
                  Tiết kiệm ngay {formatVnd(savings)} so với giá niêm yết
                </div>
              </div>

              {/* Buying Transparency / Value Box */}
              <div className="mt-5 rounded-2xl border border-zinc-200/80 bg-zinc-50/70 p-4">
                <div className="mb-2.5 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-zinc-700">
                  <Sparkles className="h-3.5 w-3.5 text-[#FF4D1C]" />
                  Thông tin mua hàng an toàn
                </div>
                <ul className="space-y-2 text-xs font-medium text-zinc-600">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span>
                      Bấm nút bên dưới sẽ chuyển thẳng sang website chính thức{" "}
                      <strong className="text-zinc-900">{brand.name}</strong> để đặt hàng và bảo hành.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span>
                      Không qua link đợi quảng cáo, không mất thêm bất kỳ khoản phí nào khi mua.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span>
                      Giá khuyến mãi có thể thay đổi hoặc hết suất sớm tùy chương trình của{" "}
                      <strong className="text-zinc-900">{brand.name}</strong>.
                    </span>
                  </li>
                </ul>
              </div>

              {/* Primary CTA */}
              <div className="mt-6 space-y-2.5">
                <a
                  href={product.aff_link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#FF4D1C] px-6 py-4 font-display text-base font-extrabold text-white shadow-md shadow-[#FF4D1C]/20 transition hover:bg-[#E53E10] hover:shadow-lg"
                >
                  <span>MUA NGAY TẠI {brand.name.toUpperCase()}</span>
                  <ExternalLink className="h-4.5 w-4.5" />
                </a>

                <div className="grid grid-cols-2 gap-2.5">
                  <Link
                    href="/"
                    className="rounded-xl border border-zinc-200 bg-white py-3 text-center text-xs font-bold text-zinc-700 transition hover:border-zinc-950 hover:text-zinc-950"
                  >
                    Xem thêm {catalog.products.length - 1} sản phẩm
                  </Link>
                  <Link
                    href="/"
                    className="rounded-xl border border-zinc-200 bg-white py-3 text-center text-xs font-bold text-zinc-700 transition hover:border-zinc-950 hover:text-zinc-950"
                  >
                    Kho {catalog.vouchers.length} mã giảm giá
                  </Link>
                </div>
              </div>
            </div>
          </div>

          {/* Right Sidebar Rail (fills widescreen space cleanly with high-converting suggestions) */}
          <aside className="space-y-4 lg:col-span-3">
            <div className="rounded-3xl border border-zinc-200/80 bg-white p-4 shadow-xs">
              <div className="mb-3 flex items-center justify-between border-b border-zinc-100 pb-2.5">
                <span className="font-display text-sm font-extrabold text-zinc-950">
                  Cùng tầm giá đáng xem
                </span>
                <span className="rounded-full bg-[#FFF1EC] px-2 py-0.5 text-[10px] font-bold text-[#FF4D1C]">
                  HOT
                </span>
              </div>
              <div className="space-y-2.5">
                {sidebarPicks.map((item) => {
                  const im = getBrandMeta(item.merchant, item.domain);
                  return (
                    <Link
                      key={item.id}
                      href={`/p/${item.slug}/`}
                      className="group flex items-center gap-3 rounded-2xl border border-zinc-100 p-2 transition hover:border-zinc-300 hover:bg-zinc-50"
                    >
                      <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-zinc-100 bg-white p-1">
                        <img
                          src={item.image}
                          alt={item.name}
                          className="h-full w-full object-contain"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className={`text-[10px] font-bold uppercase ${im.color}`}>
                          {im.name}
                        </div>
                        <div className="line-clamp-2 text-xs font-semibold leading-snug text-zinc-900 group-hover:text-[#FF4D1C]">
                          {item.name}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5">
                          <span className="tabular-nums font-display text-xs font-extrabold text-[#E11D48]">
                            {formatVnd(item.sale_price)}
                          </span>
                          <span className="rounded bg-red-50 px-1 py-0.2 text-[10px] font-bold text-red-600">
                            -{item.discount_pct}%
                          </span>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>

            {/* Quick Voucher Hub Card */}
            <Link
              href="/"
              className="block rounded-3xl border border-zinc-900 bg-zinc-950 p-5 text-white shadow-xs transition hover:bg-[#FF4D1C] hover:border-[#FF4D1C]"
            >
              <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Mẹo tiết kiệm thêm
              </div>
              <div className="font-display mt-1 text-base font-extrabold leading-snug">
                Khám phá kho {catalog.vouchers.length} mã giảm giá &amp; 10 thương hiệu lớn
              </div>
              <div className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-white/90">
                <span>Mở trang chủ Rada Deal</span>
                <ChevronRight className="h-4 w-4" />
              </div>
            </Link>
          </aside>
        </section>

        {/* Full-width Related Deals Grid (5 columns on wide desktop) */}
        <section className="mt-8">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-lg font-extrabold tracking-tight text-zinc-950 sm:text-xl">
              Deal giảm sâu khác đáng xem hôm nay
            </h2>
            <Link
              href="/"
              className="text-xs font-bold text-[#FF4D1C] hover:underline underline-offset-2"
            >
              Xem tất cả →
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5">
            {related.map((r) => {
              const rBrand = getBrandMeta(r.merchant, r.domain);
              return (
                <Link
                  key={r.id}
                  href={`/p/${r.slug}/`}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-zinc-200/80 bg-white transition duration-200 hover:-translate-y-1 hover:border-zinc-300 hover:shadow-md"
                >
                  <div className="relative aspect-square bg-white p-4">
                    <img
                      src={r.image}
                      alt={r.name}
                      loading="lazy"
                      className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-105"
                    />
                    <span className="absolute left-3 top-3 rounded-lg bg-[#FF4D1C] px-2 py-0.5 font-display text-xs font-extrabold text-white">
                      -{r.discount_pct}%
                    </span>
                  </div>
                  <div className="flex flex-1 flex-col border-t border-zinc-100 p-3.5">
                    <span className={`text-[10.5px] font-bold uppercase tracking-wide ${rBrand.color}`}>
                      {rBrand.name}
                    </span>
                    <div className="mt-1 line-clamp-2 flex-1 text-xs font-semibold leading-snug text-zinc-900">
                      {r.name}
                    </div>
                    <div className="mt-2.5 flex items-baseline gap-2">
                      <span className="tabular-nums font-display text-base font-extrabold text-[#FF4D1C]">
                        {formatVnd(r.sale_price)}
                      </span>
                      <span className="tabular-nums text-[11px] text-zinc-400 line-through">
                        {formatVnd(r.price)}
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      </main>

      {/* Mobile Sticky Bottom Buy Bar (CellphoneS / Shopee App style) */}
      <div className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-between gap-3 border-t border-zinc-200 bg-white/95 px-4 py-3 backdrop-blur-md md:hidden">
        <div className="min-w-0">
          <div className="tabular-nums font-display text-lg font-extrabold leading-none text-[#FF4D1C]">
            {formatVnd(product.sale_price)}
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-zinc-500">
            <span className="line-through">{formatVnd(product.price)}</span>
            <span className="font-bold text-emerald-600">-{product.discount_pct}%</span>
          </div>
        </div>
        <a
          href={product.aff_link}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#FF4D1C] px-5 py-3 font-display text-xs font-extrabold text-white shadow-sm"
        >
          <span>MUA NGAY</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>
    </div>
  );
}
