import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, Flame, ShieldCheck } from "lucide-react";
import { loadCatalog } from "@/lib/catalog";
import { formatVnd } from "@/lib/format";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

export function generateStaticParams() {
  const catalog = loadCatalog();
  return catalog.products.map((p) => ({ slug: p.slug }));
}

function getBrandLabel(merchant: string, domain: string): { label: string; color: string } {
  const m = `${merchant} ${domain}`.toLowerCase();
  if (m.includes("cellphones")) return { label: "CellphoneS Chính Hãng", color: "text-red-600" };
  if (m.includes("concung")) return { label: "Con Cưng Chính Hãng", color: "text-pink-600" };
  if (m.includes("hoangha")) return { label: "Hoàng Hà Mobile", color: "text-emerald-600" };
  return { label: "Tiki Chính Hãng", color: "text-blue-600" };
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

  const brand = getBrandLabel(product.merchant, product.domain);
  const savings = Math.max(0, product.price - product.sale_price);
  const related = catalog.products
    .filter((p) => p.id !== product.id)
    .sort((a, b) => b.discount_pct - a.discount_pct)
    .slice(0, 4);

  return (
    <div className="min-h-screen bg-[#FAFAFA] px-4 py-6 sm:py-10">
      <div className="mx-auto max-w-lg">
        <nav className="mb-5 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <img
              src={`${BASE_PATH}/assets/avatar.jpg`}
              alt="Rada Deal"
              className="h-8 w-8 rounded-lg"
            />
            <span className="font-display text-base font-extrabold text-zinc-950">
              RADA DEAL
            </span>
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-bold text-zinc-700 hover:border-zinc-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Xem tất cả ưu đãi
          </Link>
        </nav>

        <main className="overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-md">
          <div className="relative aspect-square w-full bg-white p-6">
            <img
              src={product.image}
              alt={product.name}
              className="h-full w-full object-contain"
            />
            <div className="absolute left-4 top-4 flex items-center gap-1.5">
              <span className="rounded-xl bg-[#FF4D1C] px-3 py-1 font-display text-sm font-extrabold text-white shadow-xs">
                -{product.discount_pct}%
              </span>
              {product.discount_pct >= 30 && (
                <span className="inline-flex items-center gap-1 rounded-xl bg-zinc-950 px-2.5 py-1 font-display text-xs font-extrabold text-amber-400">
                  <Flame className="h-3.5 w-3.5 fill-amber-400" />
                  HOT
                </span>
              )}
            </div>
          </div>

          <div className="border-t border-zinc-100 p-6">
            <div className="flex items-center gap-2">
              <span className={`text-xs font-bold uppercase tracking-wide ${brand.color}`}>
                {brand.label}
              </span>
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                <ShieldCheck className="h-3 w-3" />
                Link chính hãng
              </span>
            </div>

            <h1 className="font-display mt-2 text-lg font-extrabold leading-snug text-zinc-950">
              {product.name}
            </h1>

            <div className="mt-4 flex items-baseline gap-3">
              <span className="tabular-nums font-display text-3xl font-extrabold text-[#FF4D1C]">
                {formatVnd(product.sale_price)}
              </span>
              <span className="tabular-nums text-sm font-medium text-zinc-400 line-through">
                {formatVnd(product.price)}
              </span>
            </div>
            <div className="mt-1 text-sm font-bold text-emerald-600">
              Tiết kiệm {formatVnd(savings)} so với giá gốc
            </div>

            <a
              href={product.aff_link}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#FF4D1C] py-3.5 font-display text-sm font-extrabold text-white shadow-sm transition hover:bg-[#E53E10]"
            >
              <span>Săn deal này ngay trên {brand.label.replace(" Chính Hãng", "")}</span>
              <ExternalLink className="h-4 w-4" />
            </a>

            <Link
              href="/"
              className="mt-3 block w-full rounded-2xl border border-zinc-200 py-3 text-center text-xs font-bold text-zinc-700 transition hover:border-zinc-900"
            >
              Xem thêm {catalog.products.length + catalog.vouchers.length} deal &amp; mã giảm giá khác
            </Link>
          </div>
        </main>

        <section className="mt-8">
          <h2 className="mb-3 font-display text-xs font-extrabold uppercase tracking-wider text-zinc-500">
            Deal giảm sâu khác hôm nay
          </h2>
          <div className="grid grid-cols-2 gap-3">
            {related.map((r) => (
              <Link
                key={r.id}
                href={`/p/${r.slug}/`}
                className="flex flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white p-3 transition hover:border-zinc-900"
              >
                <div className="relative aspect-square bg-white p-2">
                  <img
                    src={r.image}
                    alt={r.name}
                    className="h-full w-full object-contain"
                  />
                  <span className="absolute left-1 top-1 rounded-md bg-[#FF4D1C] px-1.5 py-0.5 font-display text-[11px] font-extrabold text-white">
                    -{r.discount_pct}%
                  </span>
                </div>
                <div className="mt-2 line-clamp-2 text-xs font-semibold text-zinc-900">
                  {r.name}
                </div>
                <div className="mt-1 tabular-nums font-display text-sm font-extrabold text-[#FF4D1C]">
                  {formatVnd(r.sale_price)}
                </div>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
